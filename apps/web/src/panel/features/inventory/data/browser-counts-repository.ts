import { type ApiClient, ApiError } from '@cumavi-pos/api-client';

import type { ApiProduct } from '@/panel/features/catalog/data/http-catalog-repository';
import {
  adjustmentsOf,
  type CountInput,
  type CountLine,
  type CountsRepository,
  type CountSummary,
  countProgress,
  type InventoryCount,
} from '../domain/count';
import { stockRowsOf } from './http-inventory-repository';

// Inventory counts while the backend has no `/v1/inventory-counts` (BN26):
// the count in progress lives in this browser, and applying it records each
// difference as a real stock adjustment with reason `count` and the count's
// number (and category) as the line note. The list adds the counts applied
// from other browsers, rebuilt from those adjustments.

/** A count kept in the browser, with what links it to its adjustments. */
interface StoredCount extends InventoryCount {
  idempotencyKey: string;
  /** Key of the adjustment batch, set before sending it so a retry is not applied twice. */
  applyKey: string | null;
  /** The backend's batch of the adjustments, once applied. */
  batchId: string | null;
}

/** A stock movement as `GET /v1/stock-movements` returns it. */
export interface ApiCountMovement {
  productId: string;
  productName: string;
  variantId: string | null;
  variantLabel: string | null;
  delta: number;
  stockAfter: number;
  reason: string | null;
  note: string | null;
  unitCost: number | null;
  batchId: string | null;
  userName: string;
  createdAt: string;
}

const STORAGE_PREFIX = 'cumavi.panel.counts.';
/** Counts rebuilt from another browser's adjustments. */
const REMOTE_PREFIX = 'batch-';
const COUNT_NUMBER = /^CI-(\d{4,})$/;
const NOTE_SEPARATOR = ' · ';
/** `CI-0003` or `CI-0003 · Calzado`: the note of a count's adjustments. */
const COUNT_NOTE = /^(CI-\d{4,})(?: · (.+))?$/;
/** Pages of 100 adjustments read to find the counts applied elsewhere. */
const REMOTE_PAGES = 5;

const error = (status: number, code: string) => new ApiError({ status, code, message: code });
const numberOf = (value: string) => Number(COUNT_NUMBER.exec(value)?.[1] ?? 0);

export function summaryOf(count: InventoryCount): CountSummary {
  const progress = countProgress(count.lines);
  return {
    id: count.id,
    number: count.number,
    status: count.status,
    branchId: count.branchId,
    categoryName: count.categoryName,
    lines: progress.lines,
    counted: progress.counted,
    withDifference: progress.withDifference,
    createdBy: count.createdBy,
    createdAt: count.createdAt,
    appliedAt: count.appliedAt,
  };
}

/** Note of a count's adjustments: its number, and its category when it has one. */
export function countNote(count: Pick<InventoryCount, 'number' | 'categoryName'>): string {
  return count.categoryName ? `${count.number}${NOTE_SEPARATOR}${count.categoryName}` : count.number;
}

/**
 * Applied counts rebuilt from the adjustments with reason `count` whose note
 * is a count's (`CI-0003 · Calzado`), one per batch. Only the lines that
 * changed the stock are known: counted = the stock after, expected = before.
 */
export function countsFromMovements(movements: readonly ApiCountMovement[], branchId: string): InventoryCount[] {
  const batches = new Map<string, ApiCountMovement[]>();
  for (const movement of movements) {
    if (movement.reason !== 'count' || !movement.batchId || !COUNT_NOTE.test(movement.note ?? '')) continue;
    batches.set(movement.batchId, [...(batches.get(movement.batchId) ?? []), movement]);
  }
  return [...batches.entries()].map(([batchId, lines]) => {
    const first = lines[0]!;
    const [, number, categoryName] = COUNT_NOTE.exec(first.note!)!;
    return {
      id: `${REMOTE_PREFIX}${batchId}`,
      number: number!,
      status: 'applied',
      branchId,
      categoryId: null,
      categoryName: categoryName ?? null,
      note: null,
      lines: lines.map((movement, index) => ({
        id: `${batchId}-${index + 1}`,
        variantId: movement.variantId ?? movement.productId,
        productId: movement.productId,
        productName: movement.productName,
        variantLabel: movement.variantLabel ?? '',
        sku: null,
        barcode: null,
        expected: movement.stockAfter - movement.delta,
        counted: movement.stockAfter,
        unitCost: movement.unitCost,
      })),
      createdBy: first.userName,
      createdAt: first.createdAt,
      updatedAt: first.createdAt,
      appliedAt: first.createdAt,
      appliedBy: first.userName,
      cancelledAt: null,
    } satisfies InventoryCount;
  });
}

/** The count without what only this browser needs. */
function publicCount(stored: StoredCount): InventoryCount {
  const count: Partial<StoredCount> = structuredClone(stored);
  delete count.idempotencyKey;
  delete count.applyKey;
  delete count.batchId;
  return count as InventoryCount;
}

export class BrowserCountsRepository implements CountsRepository {
  constructor(
    /** Carries the active branch, like the inventory repository. */
    private readonly api: ApiClient,
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly userName: string,
    private readonly storage: Pick<Storage, 'getItem' | 'setItem'> | null = typeof window === 'undefined' ? null : window.localStorage,
    private readonly newId: () => string = () => crypto.randomUUID(),
  ) {}

  async listCounts(): Promise<CountSummary[]> {
    const local = this.read().filter((count) => count.branchId === this.branchId);
    const applied = new Set(local.map((count) => count.batchId).filter(Boolean));
    const remote = (await this.remoteCounts()).filter((count) => !applied.has(count.id.slice(REMOTE_PREFIX.length)));
    return [...local, ...remote].sort((a, b) => b.createdAt.localeCompare(a.createdAt)).map(summaryOf);
  }

  async getCount(id: string): Promise<InventoryCount> {
    const local = this.read().find((count) => count.id === id);
    if (local) return publicCount(local);
    const remote = id.startsWith(REMOTE_PREFIX) ? (await this.remoteCounts()).find((count) => count.id === id) : undefined;
    if (!remote) throw error(404, 'countNotFound');
    return remote;
  }

  async createCount(input: CountInput, idempotencyKey: string): Promise<InventoryCount> {
    const branchId = this.requireBranch();
    const counts = this.read();
    const replay = counts.find((count) => count.idempotencyKey === idempotencyKey);
    if (replay) return publicCount(replay);
    // INV-R11: one count in progress per branch.
    if (counts.some((count) => count.branchId === branchId && count.status === 'in_progress')) throw error(409, 'countInProgress');

    const [products, categories, remote] = await Promise.all([
      this.products(input.categoryId),
      input.categoryId ? this.api.get<{ id: string; name: string }[]>('/categories') : Promise.resolve([]),
      this.remoteCounts(),
    ]);
    const id = `count-${this.newId()}`;
    // INV-R10: the expected stock is frozen now.
    const lines: CountLine[] = products
      .filter((product) => product.isActive)
      .flatMap((product) => stockRowsOf(product, 0))
      .map((row, index) => ({
        id: `${id}-line-${index + 1}`,
        variantId: row.variantId,
        productId: row.productId,
        productName: row.productName,
        variantLabel: row.variantLabel,
        sku: row.sku,
        barcode: row.barcode,
        expected: row.stock,
        counted: null,
        unitCost: row.unitCost ?? null,
      }));
    if (lines.length === 0) throw error(422, 'emptyStockLines');

    const last = Math.max(0, ...counts.map((count) => numberOf(count.number)), ...remote.map((count) => numberOf(count.number)));
    const now = new Date().toISOString();
    const count: StoredCount = {
      id,
      number: `CI-${String(last + 1).padStart(4, '0')}`,
      status: 'in_progress',
      branchId,
      categoryId: input.categoryId ?? null,
      categoryName: categories.find((category) => category.id === input.categoryId)?.name ?? null,
      note: input.note?.trim() || null,
      lines,
      createdBy: this.userName,
      createdAt: now,
      updatedAt: now,
      appliedAt: null,
      appliedBy: null,
      cancelledAt: null,
      idempotencyKey,
      applyKey: null,
      batchId: null,
    };
    this.write([...counts, count]);
    return publicCount(count);
  }

  async saveCount(id: string, lines: { lineId: string; counted: number | null }[]): Promise<InventoryCount> {
    const counts = this.read();
    const count = this.findOpen(counts, id);
    for (const line of lines) {
      if (line.counted !== null && (!Number.isInteger(line.counted) || line.counted < 0)) throw error(422, 'invalidStockQuantity');
      if (!count.lines.some((candidate) => candidate.id === line.lineId)) throw error(422, 'invalidStockQuantity');
    }
    for (const line of lines) count.lines.find((candidate) => candidate.id === line.lineId)!.counted = line.counted;
    count.updatedAt = new Date().toISOString();
    this.write(counts);
    return publicCount(count);
  }

  async applyCount(id: string): Promise<InventoryCount> {
    const counts = this.read();
    const count = this.findOpen(counts, id);
    const adjustments = adjustmentsOf(count.lines);
    if (adjustments.length > 0) {
      // Saved before sending: a retry after a lost answer reuses the key.
      count.applyKey ??= this.newId();
      this.write(counts);
      // INV-R12: the difference against the frozen stock is added to today's.
      const movements = await this.api.post<ApiCountMovement[]>(
        '/stock-movements',
        {
          id: count.applyKey,
          kind: 'adjustment',
          lines: adjustments.map(({ lineId, delta }) => {
            const line = count.lines.find((candidate) => candidate.id === lineId)!;
            return {
              productId: line.productId,
              ...(line.variantId !== line.productId && { variantId: line.variantId }),
              delta,
              reason: 'count',
              note: countNote(count),
            };
          }),
        },
        { idempotencyKey: count.applyKey },
      );
      count.batchId = movements[0]?.batchId ?? null;
    }
    count.status = 'applied';
    count.appliedAt = new Date().toISOString();
    count.appliedBy = this.userName;
    count.updatedAt = count.appliedAt;
    this.write(counts);
    return publicCount(count);
  }

  async cancelCount(id: string): Promise<InventoryCount> {
    const counts = this.read();
    const count = this.findOpen(counts, id);
    count.status = 'cancelled';
    count.cancelledAt = new Date().toISOString();
    count.updatedAt = count.cancelledAt;
    this.write(counts);
    return publicCount(count);
  }

  private requireBranch(): string {
    if (!this.branchId) throw error(403, 'branchForbidden');
    return this.branchId;
  }

  /** In progress and in the active branch. */
  private findOpen(counts: StoredCount[], id: string): StoredCount {
    const count = counts.find((candidate) => candidate.id === id);
    if (!count) throw error(404, 'countNotFound');
    if (count.status !== 'in_progress') throw error(409, 'invalidCountTransition');
    if (count.branchId !== this.branchId) throw error(403, 'branchForbidden');
    return count;
  }

  private async products(categoryId: string | undefined): Promise<ApiProduct[]> {
    const products: ApiProduct[] = [];
    for (let page = 1; page <= 20; page += 1) {
      const result = await this.api.get<{ items: ApiProduct[]; total: number }>('/products', { query: { categoryId, page, limit: 100 } });
      products.push(...result.items);
      if (products.length >= result.total || result.items.length === 0) break;
    }
    return products;
  }

  private async remoteCounts(): Promise<InventoryCount[]> {
    if (!this.branchId) return [];
    const movements: ApiCountMovement[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < REMOTE_PAGES; page += 1) {
      const result = await this.api.get<{ items: ApiCountMovement[]; nextCursor: string | null }>('/stock-movements', {
        query: { types: 'adjustment', cursor, limit: 100 },
      });
      movements.push(...result.items);
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    return countsFromMovements(movements, this.branchId);
  }

  private key(): string {
    return `${STORAGE_PREFIX}${this.businessId}`;
  }

  private read(): StoredCount[] {
    try {
      const raw = this.storage?.getItem(this.key());
      return raw ? (JSON.parse(raw) as StoredCount[]) : [];
    } catch {
      return [];
    }
  }

  private write(counts: StoredCount[]): void {
    try {
      this.storage?.setItem(this.key(), JSON.stringify(counts));
    } catch {
      // Storage full or blocked: the count lasts until the page is reloaded.
    }
  }
}
