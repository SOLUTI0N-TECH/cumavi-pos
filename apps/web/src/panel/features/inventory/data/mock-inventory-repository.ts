import { ApiError, type Page } from '@cumavi-pos/api-client';

import { normalizeText } from '@/panel/features/catalog/domain/codes';
import { stockLevelOf, variantLabel } from '@/panel/features/catalog/domain/product';
import { DEFAULT_VARIANT_KEY } from '@/panel/features/catalog/domain/product-draft';
import type { StoredProduct } from '@/panel/features/catalog/data/demo-catalog';
import { LOW_STOCK_THRESHOLD, mockCatalogState } from '@/panel/features/catalog/data/mock-catalog-repository';
import { mockDelay } from '@/panel/shared/mock-delay';
import { boliviaTime } from '@/panel/shared/mock-time';
import type {
  InventoryRepository,
  MovementBatch,
  MovementQuery,
  MovementPage,
  MovementType,
  StockMovement,
  StockQuery,
  StockRow,
  StockTransfer,
  TransferInput,
  TransferQuery,
} from '../domain/stock';

// Demo inventory in memory. Stock lives in the demo catalog (so Productos and
// Inventario always agree); this keeps the movements ledger and transfers,
// with the rules and error codes of docs/modulos/inventario.md §4.

interface StoredMovement extends StockMovement {
  branchId: string;
}

interface InventoryState {
  movements: StoredMovement[];
  transfers: StockTransfer[];
  /** Idempotency-Key → result, as the API replays a repeated request. */
  replies: Map<string, unknown>;
  /** `branchId|variantId` → minimum stock (B10). */
  mins: Map<string, number>;
}

const states = new Map<string, InventoryState>();
let counter = 0;
const TIME_ZONE = 'America/La_Paz';

const error = (status: number, code: string, details?: unknown) =>
  new ApiError({ status, code, message: code, details: details as Record<string, unknown> | undefined });

/** Id of the hidden variant of a simple product (D11). */
export function defaultVariantId(productId: string): string {
  return `${productId}-default`;
}

interface VariantRef {
  product: StoredProduct;
  variantId: string;
  key: string;
  label: string;
  sku: string | null;
  barcode: string | null;
}

function variantsOf(product: StoredProduct): VariantRef[] {
  if (!product.hasVariants) {
    return [
      {
        product,
        variantId: defaultVariantId(product.id),
        key: DEFAULT_VARIANT_KEY,
        label: '',
        sku: product.sku,
        barcode: product.barcode,
      },
    ];
  }
  return product.variants
    .filter((variant) => variant.isActive)
    .map((variant) => ({
      product,
      variantId: variant.id,
      key: variant.key,
      label: variantLabel(product.options, variant.optionValues),
      sku: variant.sku,
      barcode: variant.barcode,
    }));
}

function findVariant(businessId: string, variantId: string): VariantRef {
  for (const product of mockCatalogState(businessId).products) {
    const found = variantsOf(product).find((variant) => variant.variantId === variantId);
    if (found) return found;
  }
  throw error(404, 'variantNotFound');
}

function stockOf(ref: VariantRef, branchId: string): number {
  return ref.product.stockByBranch[branchId]?.[ref.key] ?? 0;
}

function setStock(ref: VariantRef, branchId: string, quantity: number): void {
  ref.product.stockByBranch[branchId] ??= {};
  ref.product.stockByBranch[branchId]![ref.key] = quantity;
}

function localDate(iso: string): string {
  return new Date(iso).toLocaleDateString('en-CA', { timeZone: TIME_ZONE });
}

function stateOf(businessId: string): InventoryState {
  let state = states.get(businessId);
  if (!state) {
    state =
      businessId === 'business-illimani'
        ? seed(businessId)
        : { movements: [], transfers: [], replies: new Map(), mins: new Map() };
    states.set(businessId, state);
  }
  return state;
}

/** Every demo movement of the business with its branch (the audit log reads the adjustments). */
export function mockStockMovements(businessId: string): readonly (StockMovement & { branchId: string })[] {
  return stateOf(businessId).movements;
}

/** Stock rows of every active variant in a branch, by product name (demo purchases pick from them). */
export function mockStockRows(businessId: string, branchId: string): StockRow[] {
  return mockCatalogState(businessId)
    .products.filter((product) => product.isActive)
    .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    .flatMap((product) => variantsOf(product))
    .map((ref) => rowOf(ref, branchId, false, minOf(businessId, branchId, ref.variantId)));
}

/** Variant data a purchase order line copies, with the variant's cost (demo purchases). */
export function mockVariantInfo(
  businessId: string,
  variantId: string,
): { productId: string; productName: string; variantLabel: string; sku: string | null; unitCost: number | null } {
  const ref = findVariant(businessId, variantId);
  return {
    productId: ref.product.id,
    productName: ref.product.name,
    variantLabel: ref.label,
    sku: ref.sku,
    unitCost: costOf(ref, false),
  };
}

/**
 * A purchase receipt in the demo (COM-R4, COM-R5): adds the units to the
 * branch, gives each variant the cost `nextCost` returns and writes the
 * `purchase` movements pointing to the order.
 */
export function mockReceivePurchase(
  businessId: string,
  receipt: {
    branchId: string;
    userName: string;
    sourceId: string;
    sourceNumber: string;
    note: string | null;
    lines: { variantId: string; quantity: number; unitCost: number }[];
  },
  nextCost: (current: { cost: number | null; stock: number }, incoming: { unitCost: number; quantity: number }) => number | null,
): void {
  const createdAt = new Date().toISOString();
  const state = stateOf(businessId);
  for (const line of receipt.lines.filter((candidate) => candidate.quantity > 0)) {
    const ref = findVariant(businessId, line.variantId);
    // Average cost uses the stock of the whole business (compras.md §16).
    const businessStock = Object.values(ref.product.stockByBranch).reduce((sum, byKey) => sum + (byKey[ref.key] ?? 0), 0);
    const cost = nextCost({ cost: costOf(ref, false), stock: businessStock }, line);
    if (cost !== null) setCost(ref, cost);
    const current = stockOf(ref, receipt.branchId);
    setStock(ref, receipt.branchId, current + line.quantity);
    state.movements.push(
      toStored(ref, receipt.branchId, {
        id: `movement-${(counter += 1)}`,
        type: 'purchase',
        delta: line.quantity,
        stockAfter: current + line.quantity,
        unitCost: line.unitCost,
        note: receipt.note,
        sourceId: receipt.sourceId,
        sourceNumber: receipt.sourceNumber,
        userName: receipt.userName,
        createdAt,
      }),
    );
  }
}

/**
 * Applies count differences in a branch (INV-R12): all lines or none, as
 * `adjustment` movements with the `count` reason pointing to the count.
 */
export function mockApplyCount(
  businessId: string,
  count: { branchId: string; userName: string; sourceId: string; sourceNumber: string; lines: { variantId: string; delta: number }[] },
): void {
  const planned = count.lines.map((line) => {
    const ref = findVariant(businessId, line.variantId);
    return { line, ref, current: stockOf(ref, count.branchId) };
  });
  const short = planned.filter((plan) => plan.current + plan.line.delta < 0);
  if (short.length) {
    throw error(
      409,
      'insufficientStock',
      short.map((plan) => ({ variantId: plan.ref.variantId, available: plan.current, requested: -plan.line.delta })),
    );
  }
  const createdAt = new Date().toISOString();
  for (const { line, ref, current } of planned) {
    setStock(ref, count.branchId, current + line.delta);
    stateOf(businessId).movements.push(
      toStored(ref, count.branchId, {
        id: `movement-${(counter += 1)}`,
        type: 'adjustment',
        delta: line.delta,
        stockAfter: current + line.delta,
        reason: 'count',
        sourceId: count.sourceId,
        sourceNumber: count.sourceNumber,
        userName: count.userName,
        createdAt,
      }),
    );
  }
}

/** Cost of a variant (or its simple product); with `estimate`, about half the price when it has none. */
function costOf(ref: VariantRef, estimate: boolean): number | null {
  const variant = ref.product.variants.find((candidate) => candidate.id === ref.variantId);
  const cost = variant?.costPrice ?? ref.product.costPrice ?? null;
  if (cost !== null || !estimate) return cost;
  return Math.round(ref.product.salePrice * 0.55);
}

function setCost(ref: VariantRef, cost: number): void {
  const variant = ref.product.variants.find((candidate) => candidate.id === ref.variantId);
  if (variant) variant.costPrice = cost;
  else ref.product.costPrice = cost;
}

/** Forgets the movements and transfers of a business (tests reset the catalog too). */
export function resetMockInventory(businessId: string): void {
  states.delete(businessId);
}

export class MockInventoryRepository implements InventoryRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly userName: string,
    private readonly delay: () => Promise<void> = mockDelay,
    /** Name of a demo supplier, for receipts with `supplierId`. */
    private readonly supplierName: (supplierId: string) => string | null = () => null,
  ) {}

  async listStock(query: StockQuery): Promise<Page<StockRow>> {
    await this.delay();
    const catalog = mockCatalogState(this.businessId);
    const needle = normalizeText(query.q ?? '');
    const categoryName = (id: string) => catalog.categories.find((category) => category.id === id)?.name ?? '';
    const rows = catalog.products
      .filter((product) => product.isActive)
      .filter((product) => !query.categoryId || product.categoryId === query.categoryId)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .flatMap((product) => variantsOf(product))
      .filter((ref) => {
        if (!needle) return true;
        return [ref.product.name, ref.label, ref.sku, ref.barcode, categoryName(ref.product.categoryId)].some(
          (value) => value && normalizeText(value).includes(needle),
        );
      })
      .filter((ref) => !query.variantIds || query.variantIds.includes(ref.variantId))
      .map((ref) => this.row(ref, query.allBranches ?? false))
      .filter((row) => !query.stockLevel || row.stockLevel === query.stockLevel)
      .filter((row) => !query.needsRestock || row.stockLevel !== 'ok');
    const start = (query.page - 1) * query.limit;
    return { items: rows.slice(start, start + query.limit), total: rows.length, page: query.page, limit: query.limit };
  }

  async recordMovements(batch: MovementBatch, idempotencyKey: string): Promise<StockMovement[]> {
    await this.delay();
    const state = stateOf(this.businessId);
    const replay = state.replies.get(idempotencyKey);
    if (replay) return replay as StockMovement[];
    const branchId = this.requireBranch();
    if (batch.lines.length === 0) throw error(422, 'emptyGoodsReceipt');

    // INV-R3: check every line before touching stock.
    const planned = batch.lines.map((line) => {
      const ref = findVariant(this.businessId, line.variantId);
      const current = stockOf(ref, branchId);
      const delta = line.countedQuantity !== undefined ? line.countedQuantity - current : (line.delta ?? 0);
      if (line.countedQuantity !== undefined ? line.countedQuantity < 0 : !Number.isInteger(delta) || delta === 0) {
        throw error(422, 'invalidStockQuantity');
      }
      if (batch.kind === 'receipt' && delta < 0) throw error(422, 'invalidStockQuantity');
      if (batch.kind === 'adjustment' && !line.reason) throw error(422, 'adjustmentReasonRequired');
      if (delta === 0) throw error(422, 'noStockChange');
      return { line, ref, current, delta };
    });
    const short = planned.filter((plan) => plan.current + plan.delta < 0);
    if (short.length) {
      throw error(
        409,
        'insufficientStock',
        short.map((plan) => ({ variantId: plan.ref.variantId, available: plan.current, requested: -plan.delta })),
      );
    }

    const createdAt = new Date().toISOString();
    const movements = planned.map(({ line, ref, current, delta }) => {
      setStock(ref, branchId, current + delta);
      // INV-R6 with the default cost_update_mode (last): a receipt cost becomes the variant's cost.
      if (line.unitCost !== undefined) setCost(ref, line.unitCost);
      return this.movement(ref, branchId, {
        type: batch.kind === 'receipt' ? 'purchase' : 'adjustment',
        delta,
        stockAfter: current + delta,
        reason: batch.kind === 'adjustment' ? (line.reason ?? null) : null,
        note: batch.note ?? null,
        unitCost: line.unitCost ?? null,
        ...(batch.kind === 'receipt' && batch.supplierId ? { supplierName: this.supplierName(batch.supplierId) } : {}),
        createdAt,
      });
    });
    state.movements.push(...movements);
    const result = movements.map(stripBranch);
    state.replies.set(idempotencyKey, result);
    return result;
  }

  async listMovements(query: MovementQuery): Promise<MovementPage> {
    await this.delay();
    const branchId = this.requireBranch();
    const matching = stateOf(this.businessId)
      .movements.filter((movement) => movement.branchId === branchId)
      .filter((movement) => !query.productId || movement.productId === query.productId)
      .filter((movement) => !query.variantId || movement.variantId === query.variantId)
      .filter((movement) => !query.type || movement.type === query.type)
      .filter((movement) => !query.from || localDate(movement.createdAt) >= query.from)
      .filter((movement) => !query.to || localDate(movement.createdAt) <= query.to)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.id.localeCompare(a.id));
    const start = Number(query.cursor ?? 0) || 0;
    const items = matching.slice(start, start + query.limit).map(stripBranch);
    const next = start + query.limit;
    return { items, nextCursor: next < matching.length ? String(next) : null };
  }

  async listTransfers(query: TransferQuery): Promise<StockTransfer[]> {
    await this.delay();
    const branchId = this.requireBranch();
    return stateOf(this.businessId)
      .transfers.filter((transfer) =>
        query.direction === 'out'
          ? transfer.fromBranchId === branchId
          : query.direction === 'in'
            ? transfer.toBranchId === branchId
            : transfer.fromBranchId === branchId || transfer.toBranchId === branchId,
      )
      // An incoming draft is not the destination's business yet.
      .filter((transfer) => transfer.fromBranchId === branchId || transfer.status !== 'draft')
      .filter((transfer) => !query.status || transfer.status === query.status)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(copyTransfer);
  }

  async getTransfer(id: string): Promise<StockTransfer> {
    await this.delay();
    return copyTransfer(this.findTransfer(id));
  }

  async createTransfer(input: TransferInput, idempotencyKey: string): Promise<StockTransfer> {
    await this.delay();
    const state = stateOf(this.businessId);
    const replay = state.replies.get(idempotencyKey);
    if (replay) return replay as StockTransfer;
    const branchId = this.requireBranch();
    if (input.toBranchId === branchId) throw error(422, 'transferSameBranch');
    if (input.lines.length === 0) throw error(422, 'emptyStockLines');
    const lines = input.lines.map((line) => {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) throw error(422, 'invalidStockQuantity');
      const ref = findVariant(this.businessId, line.variantId);
      return {
        variantId: ref.variantId,
        productId: ref.product.id,
        productName: ref.product.name,
        variantLabel: ref.label,
        sku: ref.sku,
        quantitySent: line.quantity,
        quantityReceived: null,
      };
    });
    const transfer: StockTransfer = {
      id: `transfer-${(counter += 1)}`,
      number: `TR-${String(state.transfers.length + 1).padStart(4, '0')}`,
      status: 'draft',
      fromBranchId: branchId,
      toBranchId: input.toBranchId,
      note: input.note ?? null,
      lines,
      createdBy: this.userName,
      createdAt: new Date().toISOString(),
      sentAt: null,
      receivedAt: null,
      receivedBy: null,
    };
    state.transfers.push(transfer);
    state.replies.set(idempotencyKey, copyTransfer(transfer));
    return copyTransfer(transfer);
  }

  async sendTransfer(id: string): Promise<StockTransfer> {
    await this.delay();
    const transfer = this.findTransfer(id);
    if (transfer.status !== 'draft') throw error(409, 'invalidTransferTransition');
    if (transfer.fromBranchId !== this.branchId) throw error(403, 'branchForbidden');
    const planned = transfer.lines.map((line) => {
      const ref = findVariant(this.businessId, line.variantId);
      return { line, ref, current: stockOf(ref, transfer.fromBranchId) };
    });
    const short = planned.filter((plan) => plan.current < plan.line.quantitySent);
    if (short.length) {
      throw error(
        409,
        'insufficientStock',
        short.map((plan) => ({ variantId: plan.ref.variantId, available: plan.current, requested: plan.line.quantitySent })),
      );
    }
    const createdAt = new Date().toISOString();
    for (const { line, ref, current } of planned) {
      setStock(ref, transfer.fromBranchId, current - line.quantitySent);
      stateOf(this.businessId).movements.push(
        this.movement(ref, transfer.fromBranchId, {
          type: 'transfer_out',
          delta: -line.quantitySent,
          stockAfter: current - line.quantitySent,
          sourceId: transfer.id,
          sourceNumber: transfer.number,
          createdAt,
        }),
      );
    }
    transfer.status = 'sent';
    transfer.sentAt = createdAt;
    return copyTransfer(transfer);
  }

  async receiveTransfer(
    id: string,
    lines: { variantId: string; quantityReceived: number }[],
    note?: string,
  ): Promise<StockTransfer> {
    await this.delay();
    const transfer = this.findTransfer(id);
    if (transfer.status !== 'sent') throw error(409, 'invalidTransferTransition');
    if (transfer.toBranchId !== this.branchId) throw error(403, 'branchForbidden');
    const received = new Map(lines.map((line) => [line.variantId, line.quantityReceived]));
    for (const line of transfer.lines) {
      const quantity = received.get(line.variantId) ?? 0;
      if (!Number.isInteger(quantity) || quantity < 0 || quantity > line.quantitySent) {
        throw error(422, 'invalidStockQuantity');
      }
    }
    const createdAt = new Date().toISOString();
    for (const line of transfer.lines) {
      const quantity = received.get(line.variantId) ?? 0;
      line.quantityReceived = quantity;
      if (quantity === 0) continue;
      const ref = findVariant(this.businessId, line.variantId);
      const current = stockOf(ref, transfer.toBranchId);
      setStock(ref, transfer.toBranchId, current + quantity);
      stateOf(this.businessId).movements.push(
        this.movement(ref, transfer.toBranchId, {
          type: 'transfer_in',
          delta: quantity,
          stockAfter: current + quantity,
          sourceId: transfer.id,
          sourceNumber: transfer.number,
          note: note?.trim() || null,
          createdAt,
        }),
      );
    }
    transfer.status = 'received';
    transfer.receivedAt = createdAt;
    transfer.receivedBy = this.userName;
    if (note?.trim()) transfer.note = [transfer.note, note.trim()].filter(Boolean).join(' · ');
    return copyTransfer(transfer);
  }

  async cancelTransfer(id: string): Promise<StockTransfer> {
    await this.delay();
    const transfer = this.findTransfer(id);
    // INV-R8: only drafts; a sent transfer is received, even with 0.
    if (transfer.status !== 'draft') throw error(409, 'invalidTransferTransition');
    transfer.status = 'cancelled';
    return copyTransfer(transfer);
  }

  async setMinStock({ variantId }: Pick<StockRow, 'productId' | 'variantId'>, minStock: number | null): Promise<StockRow> {
    await this.delay();
    const branchId = this.requireBranch();
    if (minStock !== null && (!Number.isInteger(minStock) || minStock < 0 || minStock > 99_999)) {
      throw error(422, 'invalidMinStock');
    }
    const ref = findVariant(this.businessId, variantId);
    const key = `${branchId}|${variantId}`;
    if (minStock === null) stateOf(this.businessId).mins.delete(key);
    else stateOf(this.businessId).mins.set(key, minStock);
    return this.row(ref, false);
  }

  private requireBranch(): string {
    if (!this.branchId) throw error(403, 'branchForbidden');
    return this.branchId;
  }

  private findTransfer(id: string): StockTransfer {
    const transfer = stateOf(this.businessId).transfers.find((candidate) => candidate.id === id);
    if (!transfer) throw error(404, 'transferNotFound');
    return transfer;
  }

  private row(ref: VariantRef, allBranches: boolean): StockRow {
    return rowOf(ref, this.branchId, allBranches, this.branchId ? minOf(this.businessId, this.branchId, ref.variantId) : null);
  }

  private movement(
    ref: VariantRef,
    branchId: string,
    fields: Pick<StockMovement, 'type' | 'delta' | 'stockAfter' | 'createdAt'> & Partial<StockMovement>,
  ): StoredMovement {
    return {
      id: `movement-${(counter += 1)}`,
      branchId,
      productId: ref.product.id,
      productName: ref.product.name,
      variantId: ref.variantId,
      variantLabel: ref.label,
      reason: null,
      note: null,
      unitCost: null,
      sourceId: null,
      sourceNumber: null,
      userName: this.userName,
      ...fields,
    };
  }
}

function minOf(businessId: string, branchId: string, variantId: string): number | null {
  return stateOf(businessId).mins.get(`${branchId}|${variantId}`) ?? null;
}

function rowOf(ref: VariantRef, branchId: string | null, allBranches: boolean, minStock: number | null): StockRow {
  const stock = branchId ? stockOf(ref, branchId) : 0;
  const variant = ref.product.variants.find((candidate) => candidate.id === ref.variantId);
  const image =
    ref.product.images.find((candidate) => candidate.id === variant?.imageId) ?? ref.product.images[0] ?? null;
  return {
    productId: ref.product.id,
    productName: ref.product.name,
    variantId: ref.variantId,
    variantLabel: ref.label,
    categoryId: ref.product.categoryId,
    sku: ref.sku,
    barcode: ref.barcode,
    imageUrl: image?.url ?? null,
    unitCost: variant?.costPrice ?? ref.product.costPrice ?? null,
    stock,
    minStock,
    // A minimum of the variant replaces the business threshold.
    stockLevel: stockLevelOf(stock, minStock ?? LOW_STOCK_THRESHOLD),
    ...(allBranches
      ? {
          stockByBranch: Object.fromEntries(
            Object.entries(ref.product.stockByBranch).map(([branchId, byKey]) => [branchId, byKey[ref.key] ?? 0]),
          ),
        }
      : {}),
  };
}

function stripBranch(stored: StoredMovement): StockMovement {
  const movement: Partial<StoredMovement> = { ...stored };
  delete movement.branchId;
  return movement as StockMovement;
}

function copyTransfer(transfer: StockTransfer): StockTransfer {
  return { ...transfer, lines: transfer.lines.map((line) => ({ ...line })) };
}

/**
 * History of the demo business: an `initial` movement per stocked variant a
 * month ago, then a purchase, sales, an adjustment and transfers whose
 * `stockAfter` add up to the stock the catalog has today.
 */
function seed(businessId: string): InventoryState {
  const catalog = mockCatalogState(businessId);
  const now = Date.now();
  // Bolivian times; one still ahead today moves to just before now, keeping the order of the day.
  const at = (daysAgo: number, hour: number) =>
    new Date(Math.min(Date.parse(boliviaTime(hour, 15, daysAgo, now)), now - (24 - hour) * 60 * 1000)).toISOString();
  const refs = catalog.products.filter((product) => product.isActive).flatMap((product) => variantsOf(product));
  // Best-stocked first, so the purchases below fit in today's stock.
  const plenty = (branchId: string, minimum: number) =>
    refs
      .filter((ref) => stockOf(ref, branchId) >= minimum)
      .sort((a, b) => stockOf(b, branchId) - stockOf(a, branchId));
  const c1 = plenty('branch-c1', 6);
  const c2 = plenty('branch-c2', 4);

  type Event = Omit<StoredMovement, 'id' | 'stockAfter' | 'productId' | 'productName' | 'variantId' | 'variantLabel'> & {
    ref: VariantRef;
  };
  const event = (
    ref: VariantRef | undefined,
    branchId: string,
    type: MovementType,
    delta: number,
    createdAt: string,
    extra: Partial<Event> = {},
  ): Event[] =>
    ref
      ? [
          {
            ref,
            branchId,
            type,
            delta,
            createdAt,
            reason: null,
            note: null,
            unitCost: null,
            sourceId: null,
            sourceNumber: null,
            userName: 'Valeria Quispe',
            ...extra,
          },
        ]
      : [];

  const purchase = (order: number, ref: VariantRef | undefined, branchId: string, delta: number, createdAt: string) =>
    ref
      ? event(ref, branchId, 'purchase', delta, createdAt, {
          sourceId: `purchase-seed-${order}`,
          sourceNumber: `OC-${String(order).padStart(4, '0')}`,
          unitCost: costOf(ref, true),
          userName: 'Rosa Condori',
        })
      : [];

  const transfers: StockTransfer[] = [];
  const transfer = (
    number: number,
    status: StockTransfer['status'],
    lines: { ref: VariantRef | undefined; sent: number; received: number | null }[],
    daysAgo: number,
    fromBranchId = 'branch-c1',
    toBranchId = 'branch-c2',
  ): StockTransfer => {
    const created: StockTransfer = {
      id: `transfer-seed-${number}`,
      number: `TR-${String(number).padStart(4, '0')}`,
      status,
      fromBranchId,
      toBranchId,
      note: number === 1 ? 'Reposición para el fin de semana' : null,
      lines: lines
        .filter((line): line is { ref: VariantRef; sent: number; received: number | null } => Boolean(line.ref))
        .map((line) => ({
          variantId: line.ref.variantId,
          productId: line.ref.product.id,
          productName: line.ref.product.name,
          variantLabel: line.ref.label,
          sku: line.ref.sku,
          quantitySent: line.sent,
          quantityReceived: line.received,
        })),
      createdBy: 'Rosa Condori',
      createdAt: at(daysAgo, 9),
      sentAt: status === 'draft' ? null : at(daysAgo, 10),
      receivedAt: status === 'received' ? at(daysAgo - 1, 11) : null,
      receivedBy: status === 'received' ? 'Jorge Choque' : null,
    };
    transfers.push(created);
    return created;
  };

  const tr1 = transfer(1, 'received', [
    { ref: c1[0], sent: 4, received: 4 },
    { ref: c1[1], sent: 3, received: 2 },
  ], 10);
  const tr2 = transfer(2, 'sent', [{ ref: c1[2], sent: 2, received: null }], 2);
  transfer(3, 'draft', [{ ref: c2[0], sent: 1, received: null }], 0, 'branch-c2', 'branch-c1');

  const events: Event[] = [
    // Receipts of the demo purchase orders (purchases/data/demo-purchases.ts builds them from these).
    ...purchase(1, c1[0], 'branch-c1', 6, at(20, 10)),
    ...purchase(1, c1[3], 'branch-c1', 4, at(20, 10)),
    ...purchase(2, c1[1], 'branch-c1', 3, at(12, 11)),
    ...purchase(2, c1[2], 'branch-c1', 4, at(12, 11)),
    ...purchase(3, c2[0], 'branch-c2', 3, at(4, 15)),
    ...purchase(3, c2[1], 'branch-c2', 2, at(4, 15)),
    ...tr1.lines.flatMap((line) => [
      ...event(refs.find((ref) => ref.variantId === line.variantId), 'branch-c1', 'transfer_out', -line.quantitySent, at(10, 10), {
        sourceId: tr1.id,
        sourceNumber: tr1.number,
        userName: 'Rosa Condori',
      }),
      ...event(refs.find((ref) => ref.variantId === line.variantId), 'branch-c2', 'transfer_in', line.quantityReceived ?? 0, at(9, 11), {
        sourceId: tr1.id,
        sourceNumber: tr1.number,
        userName: 'Jorge Choque',
      }),
    ]),
    ...event(c1[5], 'branch-c1', 'sale', -1, at(6, 16), { sourceNumber: 'V-000118', userName: 'Carla Mamani' }),
    ...event(c1[0], 'branch-c1', 'sale', -2, at(5, 12), { sourceNumber: 'V-000121', userName: 'Carla Mamani' }),
    ...event(c1[6], 'branch-c1', 'adjustment', -1, at(5, 18), { reason: 'damage', note: 'Costura abierta' }),
    ...event(c2[1], 'branch-c2', 'sale', -1, at(3, 15), { sourceNumber: 'V-000124', userName: 'Jorge Choque' }),
    ...tr2.lines.flatMap((line) =>
      event(refs.find((ref) => ref.variantId === line.variantId), 'branch-c1', 'transfer_out', -line.quantitySent, at(2, 10), {
        sourceId: tr2.id,
        sourceNumber: tr2.number,
        userName: 'Rosa Condori',
      }),
    ),
    ...event(c1[7], 'branch-c1', 'sale', -3, at(1, 17), { sourceNumber: 'V-000127', userName: 'Carla Mamani' }),
    // Applied by the demo count CI-0001 (inventory/data/mock-counts-repository.ts).
    ...event(c1[3], 'branch-c1', 'adjustment', 1, at(0, 9), {
      reason: 'count',
      note: 'Conteo de la mañana',
      sourceId: 'count-seed-1',
      sourceNumber: 'CI-0001',
      userName: 'Rosa Condori',
    }),
  ].filter((candidate) => candidate.delta !== 0);

  // Today's stock minus every later event = the initial stock a month ago.
  const movements: StoredMovement[] = [];
  const keyOf = (ref: VariantRef, branchId: string) => `${branchId}|${ref.variantId}`;
  const later = new Map<string, number>();
  for (const candidate of events) {
    const key = keyOf(candidate.ref, candidate.branchId);
    later.set(key, (later.get(key) ?? 0) + candidate.delta);
  }
  const running = new Map<string, number>();
  for (const branchId of ['branch-c1', 'branch-c2']) {
    for (const ref of refs) {
      const initial = stockOf(ref, branchId) - (later.get(keyOf(ref, branchId)) ?? 0);
      running.set(keyOf(ref, branchId), Math.max(0, initial));
      if (initial > 0) {
        movements.push(toStored(ref, branchId, { type: 'initial', delta: initial, stockAfter: initial, createdAt: at(30, 9) }));
      }
    }
  }
  for (const candidate of [...events].sort((a, b) => a.createdAt.localeCompare(b.createdAt))) {
    const key = keyOf(candidate.ref, candidate.branchId);
    const stockAfter = (running.get(key) ?? 0) + candidate.delta;
    running.set(key, stockAfter);
    const { ref, ...fields } = candidate;
    movements.push(toStored(ref, candidate.branchId, { ...fields, stockAfter }));
  }
  // A few minimums of their own: best sellers want more on the shelf than the threshold.
  const mins = new Map<string, number>([
    ...c1.slice(0, 2).map((ref): [string, number] => [`branch-c1|${ref.variantId}`, stockOf(ref, 'branch-c1') + 2]),
    ...c1.slice(4, 6).map((ref): [string, number] => [`branch-c1|${ref.variantId}`, 3]),
    ...c2.slice(0, 1).map((ref): [string, number] => [`branch-c2|${ref.variantId}`, stockOf(ref, 'branch-c2') + 1]),
  ]);
  return { movements, transfers, replies: new Map(), mins };
}

function toStored(
  ref: VariantRef,
  branchId: string,
  fields: Pick<StockMovement, 'type' | 'delta' | 'stockAfter' | 'createdAt'> & Partial<StoredMovement>,
): StoredMovement {
  return {
    id: `movement-seed-${(counter += 1)}`,
    productId: ref.product.id,
    productName: ref.product.name,
    variantId: ref.variantId,
    variantLabel: ref.label,
    reason: null,
    note: null,
    unitCost: null,
    sourceId: null,
    sourceNumber: null,
    userName: 'Valeria Quispe',
    ...fields,
    branchId,
  };
}
