import { ApiError } from '@cumavi-pos/api-client';

import { mockCatalogState } from '@/panel/features/catalog/data/mock-catalog-repository';
import { mockDelay } from '@/panel/shared/mock-delay';
import {
  adjustmentsOf,
  type CountInput,
  type CountLine,
  type CountsRepository,
  type CountSummary,
  countProgress,
  type InventoryCount,
} from '../domain/count';
import type { StockRow } from '../domain/stock';
import { mockApplyCount, mockStockMovements, mockStockRows } from './mock-inventory-repository';

// Demo inventory counts with INV-R10 to INV-R13: CI-0001 was applied this
// morning in Sopocachi (its adjustment is in the stock history) and CI-0002
// is half counted in Miraflores.

interface CountsState {
  counts: InventoryCount[];
  replies: Map<string, unknown>;
}

const states = new Map<string, CountsState>();
let counter = 0;

const error = (status: number, code: string) => new ApiError({ status, code, message: code });

const copy = (count: InventoryCount): InventoryCount => structuredClone(count);

function lineOf(row: StockRow, id: string): CountLine {
  return {
    id,
    variantId: row.variantId,
    productId: row.productId,
    productName: row.productName,
    variantLabel: row.variantLabel,
    sku: row.sku,
    barcode: row.barcode,
    expected: row.stock,
    counted: null,
    unitCost: row.unitCost ?? null,
  };
}

function categoryName(businessId: string, categoryId: string | null): string | null {
  return categoryId ? (mockCatalogState(businessId).categories.find((category) => category.id === categoryId)?.name ?? null) : null;
}

function stateOf(businessId: string): CountsState {
  let state = states.get(businessId);
  if (!state) {
    state = { counts: businessId === 'business-illimani' ? seed(businessId) : [], replies: new Map() };
    states.set(businessId, state);
  }
  return state;
}

export function resetMockCounts(businessId: string): void {
  states.delete(businessId);
}

function seed(businessId: string): InventoryCount[] {
  const counts: InventoryCount[] = [];
  const applied = mockStockMovements(businessId).find((movement) => movement.sourceId === 'count-seed-1');
  if (applied) {
    const rows = mockStockRows(businessId, applied.branchId);
    const categoryId = rows.find((row) => row.variantId === applied.variantId)?.categoryId ?? null;
    const lines = rows
      .filter((row) => row.categoryId === categoryId)
      .map((row, index) => {
        const line = lineOf(row, `count-line-1-${index + 1}`);
        // The counted variant had one unit less on the system before the count.
        return row.variantId === applied.variantId
          ? { ...line, expected: row.stock - applied.delta, counted: row.stock }
          : { ...line, counted: row.stock };
      });
    counts.push({
      id: 'count-seed-1',
      number: 'CI-0001',
      status: 'applied',
      branchId: applied.branchId,
      categoryId,
      categoryName: categoryName(businessId, categoryId),
      note: 'Conteo de la mañana',
      lines,
      createdBy: 'Rosa Condori',
      createdAt: new Date(new Date(applied.createdAt).getTime() - 45 * 60 * 1000).toISOString(),
      updatedAt: applied.createdAt,
      appliedAt: applied.createdAt,
      appliedBy: applied.userName,
      cancelledAt: null,
    });
  }
  const c2 = mockStockRows(businessId, 'branch-c2');
  const categoryId = c2.find((row) => row.stock > 0)?.categoryId ?? null;
  if (categoryId) {
    const lines = c2
      .filter((row) => row.categoryId === categoryId)
      .map((row, index) => {
        const line = lineOf(row, `count-line-2-${index + 1}`);
        // Half counted: most agree, one is missing a unit, one has an extra one.
        if (index % 2 === 1) return line;
        const counted = index === 0 ? Math.max(0, row.stock - 1) : index === 4 ? row.stock + 1 : row.stock;
        return { ...line, counted };
      });
    const startedAt = new Date(Date.now() - 50 * 60 * 1000).toISOString();
    counts.push({
      id: 'count-seed-2',
      number: 'CI-0002',
      status: 'in_progress',
      branchId: 'branch-c2',
      categoryId,
      categoryName: categoryName(businessId, categoryId),
      note: null,
      lines,
      createdBy: 'Rosa Condori',
      createdAt: startedAt,
      updatedAt: new Date(Date.now() - 10 * 60 * 1000).toISOString(),
      appliedAt: null,
      appliedBy: null,
      cancelledAt: null,
    });
  }
  return counts;
}

function summaryOf(count: InventoryCount): CountSummary {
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

export class MockCountsRepository implements CountsRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly userName: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async listCounts(): Promise<CountSummary[]> {
    await this.delay();
    return stateOf(this.businessId)
      .counts.filter((count) => count.branchId === this.branchId)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(summaryOf);
  }

  async getCount(id: string): Promise<InventoryCount> {
    await this.delay();
    return copy(this.find(id));
  }

  async createCount(input: CountInput, idempotencyKey: string): Promise<InventoryCount> {
    await this.delay();
    const state = stateOf(this.businessId);
    const replay = state.replies.get(idempotencyKey);
    if (replay) return copy(replay as InventoryCount);
    const branchId = this.requireBranch();
    // INV-R11: one count in progress per branch.
    if (state.counts.some((count) => count.branchId === branchId && count.status === 'in_progress')) {
      throw error(409, 'countInProgress');
    }
    const id = `count-${(counter += 1)}`;
    // INV-R10: the expected stock is frozen now.
    const lines = mockStockRows(this.businessId, branchId)
      .filter((row) => !input.categoryId || row.categoryId === input.categoryId)
      .map((row, index) => lineOf(row, `${id}-line-${index + 1}`));
    if (lines.length === 0) throw error(422, 'emptyStockLines');
    const now = new Date().toISOString();
    const count: InventoryCount = {
      id,
      number: `CI-${String(state.counts.length + 1).padStart(4, '0')}`,
      status: 'in_progress',
      branchId,
      categoryId: input.categoryId ?? null,
      categoryName: categoryName(this.businessId, input.categoryId ?? null),
      note: input.note?.trim() || null,
      lines,
      createdBy: this.userName,
      createdAt: now,
      updatedAt: now,
      appliedAt: null,
      appliedBy: null,
      cancelledAt: null,
    };
    state.counts.push(count);
    state.replies.set(idempotencyKey, copy(count));
    return copy(count);
  }

  async saveCount(id: string, lines: { lineId: string; counted: number | null }[]): Promise<InventoryCount> {
    await this.delay();
    const count = this.findOpen(id);
    for (const line of lines) {
      if (line.counted !== null && (!Number.isInteger(line.counted) || line.counted < 0)) throw error(422, 'invalidStockQuantity');
      if (!count.lines.some((candidate) => candidate.id === line.lineId)) throw error(422, 'invalidStockQuantity');
    }
    for (const line of lines) count.lines.find((candidate) => candidate.id === line.lineId)!.counted = line.counted;
    count.updatedAt = new Date().toISOString();
    return copy(count);
  }

  async applyCount(id: string): Promise<InventoryCount> {
    await this.delay();
    const count = this.findOpen(id);
    if (countProgress(count.lines).counted === 0) throw error(422, 'nothingCounted');
    // INV-R12: differences against the frozen stock, added to today's; all or none.
    mockApplyCount(this.businessId, {
      branchId: count.branchId,
      userName: this.userName,
      sourceId: count.id,
      sourceNumber: count.number,
      lines: adjustmentsOf(count.lines),
    });
    count.status = 'applied';
    count.appliedAt = new Date().toISOString();
    count.appliedBy = this.userName;
    count.updatedAt = count.appliedAt;
    return copy(count);
  }

  async cancelCount(id: string): Promise<InventoryCount> {
    await this.delay();
    const count = this.findOpen(id);
    count.status = 'cancelled';
    count.cancelledAt = new Date().toISOString();
    count.updatedAt = count.cancelledAt;
    return copy(count);
  }

  private requireBranch(): string {
    if (!this.branchId) throw error(403, 'branchForbidden');
    return this.branchId;
  }

  private find(id: string): InventoryCount {
    const count = stateOf(this.businessId).counts.find((candidate) => candidate.id === id);
    if (!count) throw error(404, 'countNotFound');
    return count;
  }

  /** In progress and in the active branch. */
  private findOpen(id: string): InventoryCount {
    const count = this.find(id);
    if (count.status !== 'in_progress') throw error(409, 'invalidCountTransition');
    if (count.branchId !== this.branchId) throw error(403, 'branchForbidden');
    return count;
  }
}
