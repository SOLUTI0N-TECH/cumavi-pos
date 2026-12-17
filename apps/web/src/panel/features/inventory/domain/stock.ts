import type { Page } from '@cumavi-pos/api-client';

import type { StockLevel } from '@/panel/features/catalog/domain/product';

// Inventory (docs/modulos/inventario.md): stock per branch and variant, the
// movements ledger and transfers between branches. A simple product has one
// hidden default variant (D11), so every stock line points to a variant id.

/** One variant (or a simple product) with its stock. */
export interface StockRow {
  productId: string;
  productName: string;
  /** Default variant id for a simple product. */
  variantId: string;
  /** `Rojo · 38`; empty for a simple product. */
  variantLabel: string;
  categoryId: string;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  /** Cost of the variant (or the product's), only with product.view_cost. */
  unitCost?: number | null;
  /** Stock of the active branch. */
  stock: number;
  /** Minimum of the variant in the active branch (B10); without one, the business threshold rules. */
  minStock: number | null;
  stockLevel: StockLevel;
  /** branch id → quantity; every branch the member sees with stock.view_all_branches. */
  stockByBranch?: Record<string, number>;
}

export interface StockQuery {
  /** Name, variant value, SKU or barcode. */
  q?: string;
  categoryId?: string;
  stockLevel?: Exclude<StockLevel, 'ok'>;
  /** Stock of every branch (stock.view_all_branches). */
  allBranches?: boolean;
  /** Only variants at or below their minimum (or out of stock): the reorder list. */
  needsRestock?: boolean;
  /** Only these variants (prefilled forms). */
  variantIds?: string[];
  page: number;
  limit: number;
}

export type MovementType =
  | 'initial'
  | 'purchase'
  | 'adjustment'
  | 'sale'
  | 'cancellation'
  | 'return'
  | 'transfer_out'
  | 'transfer_in';

export const MOVEMENT_TYPES: readonly MovementType[] = [
  'initial',
  'purchase',
  'adjustment',
  'sale',
  'cancellation',
  'return',
  'transfer_out',
  'transfer_in',
];

/** INV-R4: why an adjustment happened; `variant_removed` is set by the server (PRO-R5). */
export type AdjustmentReason = 'count' | 'damage' | 'loss' | 'other' | 'variant_removed';

export const ADJUSTMENT_REASONS: readonly Exclude<AdjustmentReason, 'variant_removed'>[] = [
  'count',
  'damage',
  'loss',
  'other',
];

export interface StockMovement {
  id: string;
  type: MovementType;
  productId: string;
  /** INV-R9: names copied when the movement happened. */
  productName: string;
  variantId: string;
  variantLabel: string;
  delta: number;
  stockAfter: number;
  reason: AdjustmentReason | null;
  note: string | null;
  unitCost?: number | null;
  /** Supplier of a receipt without purchase order (`supplierId` of the batch). */
  supplierName?: string | null;
  /** Sale, purchase or transfer behind the movement. */
  sourceId: string | null;
  sourceNumber: string | null;
  userName: string;
  createdAt: string;
}

export interface MovementQuery {
  productId?: string;
  variantId?: string;
  type?: MovementType;
  /** `YYYY-MM-DD`, both inclusive, in the business's time zone. */
  from?: string;
  to?: string;
  cursor?: string;
  limit: number;
}

export interface MovementPage {
  items: StockMovement[];
  /** Null on the last page. */
  nextCursor: string | null;
}

/** Body of `POST /v1/stock-movements`. Line ids come from the client: a retry never doubles stock. */
export interface MovementBatch {
  kind: 'receipt' | 'adjustment';
  /** Receipt: who sold the goods (B9 suppliers). */
  supplierId?: string;
  note?: string;
  lines: {
    id: string;
    productId: string;
    variantId: string;
    /** Units to add (receipt, adjustment) or remove (negative, adjustment). */
    delta?: number;
    /** Count adjustment: the server computes the difference. */
    countedQuantity?: number;
    reason?: Exclude<AdjustmentReason, 'variant_removed'>;
    unitCost?: number;
  }[];
}

export type TransferStatus = 'draft' | 'sent' | 'received' | 'cancelled';

export interface TransferLine {
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  quantitySent: number;
  /** Null until received. */
  quantityReceived: number | null;
}

export interface StockTransfer {
  id: string;
  /** `TR-0001`. */
  number: string;
  status: TransferStatus;
  fromBranchId: string;
  toBranchId: string;
  note: string | null;
  lines: TransferLine[];
  createdBy: string;
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
  receivedBy: string | null;
}

export interface TransferQuery {
  status?: TransferStatus;
  /** Relative to the active branch. */
  direction?: 'in' | 'out';
}

export interface TransferInput {
  toBranchId: string;
  note?: string;
  lines: { productId: string; variantId: string; quantity: number }[];
}

export interface InventoryRepository {
  /** Proposed BN13: one row per variant with the stock of the branch (or of every branch). */
  listStock(query: StockQuery): Promise<Page<StockRow>>;
  /** Applies a receipt or an adjustment in the active branch, all lines or none (INV-R3). */
  recordMovements(batch: MovementBatch, idempotencyKey: string): Promise<StockMovement[]>;
  listMovements(query: MovementQuery): Promise<MovementPage>;
  listTransfers(query: TransferQuery): Promise<StockTransfer[]>;
  getTransfer(id: string): Promise<StockTransfer>;
  createTransfer(input: TransferInput, idempotencyKey: string): Promise<StockTransfer>;
  sendTransfer(id: string): Promise<StockTransfer>;
  /** In the destination branch; a sent transfer is received even with 0 (INV-R8). */
  receiveTransfer(
    id: string,
    lines: { variantId: string; quantityReceived: number }[],
    note?: string,
  ): Promise<StockTransfer>;
  cancelTransfer(id: string): Promise<StockTransfer>;
  /** `PATCH /v1/stock/{variantId}/min` in the active branch; null removes the minimum. */
  setMinStock(target: Pick<StockRow, 'productId' | 'variantId'>, minStock: number | null): Promise<unknown>;
}

/**
 * Reorder suggestion (proposal): enough units to reach twice the minimum, or
 * the business threshold when the variant has no minimum of its own.
 */
export function suggestedQuantity(row: Pick<StockRow, 'stock' | 'minStock'>, threshold: number): number {
  const minimum = row.minStock ?? threshold;
  if (row.stock > minimum) return 0;
  return Math.max(1, minimum * 2 - Math.max(0, row.stock));
}

/** INV-R7: units sent that did not arrive. */
export function shortageOf(line: TransferLine): number {
  return line.quantityReceived === null ? 0 : Math.max(0, line.quantitySent - line.quantityReceived);
}

export function transferUnits(transfer: StockTransfer): { sent: number; received: number; shortage: number } {
  return transfer.lines.reduce(
    (total, line) => ({
      sent: total.sent + line.quantitySent,
      received: total.received + (line.quantityReceived ?? 0),
      shortage: total.shortage + shortageOf(line),
    }),
    { sent: 0, received: 0, shortage: 0 },
  );
}

/** Movements that add stock are shown in green, the rest in red. */
export function isIncoming(movement: Pick<StockMovement, 'delta'>): boolean {
  return movement.delta > 0;
}
