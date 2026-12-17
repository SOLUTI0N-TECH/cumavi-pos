import { parseAmount } from '@/panel/features/catalog/domain/product-draft';
import type { AdjustmentReason, MovementBatch, StockRow, TransferInput } from './stock';

// Lines of the receipt, adjustment and transfer forms. Quantities stay as
// typed text until saving; errors use the backend codes (INV-R1, INV-R4, INV-R5).

export type EntryKind = 'receipt' | 'adjustment' | 'transfer';

/** Adjustment: add units, remove units, or type what was counted (the app's three modes). */
export type AdjustmentMode = 'add' | 'remove' | 'count';

export interface LineDraft {
  /** Client id, also the movement line id (idempotent retries). */
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  barcode: string | null;
  /** Stock of the active branch when the line was added. */
  stock: number;
  quantity: string;
  mode: AdjustmentMode;
  reason: Exclude<AdjustmentReason, 'variant_removed'> | '';
  unitCost: string;
}

export type LineErrors = Record<string, string>;

export function lineFromRow(row: StockRow, id: string): LineDraft {
  return {
    id,
    variantId: row.variantId,
    productId: row.productId,
    productName: row.productName,
    variantLabel: row.variantLabel,
    sku: row.sku,
    barcode: row.barcode,
    stock: row.stock,
    quantity: '1',
    mode: 'add',
    reason: '',
    unitCost: row.unitCost === null || row.unitCost === undefined ? '' : String(row.unitCost),
  };
}

/** Adds a variant; scanning one already in the list adds one more unit instead. */
export function addLine(lines: readonly LineDraft[], row: StockRow, newId: () => string): LineDraft[] {
  const existing = lines.find((line) => line.variantId === row.variantId);
  if (!existing) return [...lines, lineFromRow(row, newId())];
  const current = /^\d+$/.test(existing.quantity.trim()) ? Number(existing.quantity.trim()) : 0;
  return lines.map((line) => (line === existing ? { ...line, quantity: String(current + 1) } : line));
}

export function updateLine(lines: readonly LineDraft[], id: string, changes: Partial<LineDraft>): LineDraft[] {
  return lines.map((line) => (line.id === id ? { ...line, ...changes } : line));
}

export function removeLine(lines: readonly LineDraft[], id: string): LineDraft[] {
  return lines.filter((line) => line.id !== id);
}

const wholeNumber = (value: string): number | null => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

/** Stock the line leaves in the branch; null while the quantity is not a whole number. */
export function resultingStock(kind: EntryKind, line: LineDraft): number | null {
  const quantity = wholeNumber(line.quantity);
  if (quantity === null) return null;
  if (kind === 'receipt') return line.stock + quantity;
  if (kind === 'transfer') return line.stock - quantity;
  if (line.mode === 'count') return quantity;
  return line.mode === 'add' ? line.stock + quantity : line.stock - quantity;
}

/**
 * Errors per field (`<lineId>.quantity`, `<lineId>.reason`, `<lineId>.unitCost`)
 * and `lines` for the whole form.
 */
export function validateLines(kind: EntryKind, lines: readonly LineDraft[]): LineErrors {
  const errors: LineErrors = {};
  if (lines.length === 0) errors.lines = kind === 'receipt' ? 'emptyGoodsReceipt' : 'emptyStockLines';
  for (const line of lines) {
    const quantity = wholeNumber(line.quantity);
    const counting = kind === 'adjustment' && line.mode === 'count';
    if (quantity === null || (!counting && quantity === 0)) {
      errors[`${line.id}.quantity`] = 'invalidStockQuantity';
    } else if ((resultingStock(kind, line) ?? 0) < 0) {
      errors[`${line.id}.quantity`] = 'insufficientStock';
    } else if (counting && quantity === line.stock) {
      errors[`${line.id}.quantity`] = 'noStockChange';
    }
    if (kind === 'adjustment' && !counting && !line.reason) errors[`${line.id}.reason`] = 'adjustmentReasonRequired';
    if (kind === 'receipt' && line.unitCost.trim() && !(parseAmount(line.unitCost) >= 0)) {
      errors[`${line.id}.unitCost`] = 'negativeCostPrice';
    }
  }
  return errors;
}

/** Form → `POST /v1/stock-movements`. A count always has the `count` reason. */
export function linesToBatch(
  kind: 'receipt' | 'adjustment',
  lines: readonly LineDraft[],
  note: string,
  { includeCost }: { includeCost: boolean },
): MovementBatch {
  return {
    kind,
    ...(note.trim() ? { note: note.trim() } : {}),
    lines: lines.map((line) => {
      const quantity = Number(line.quantity.trim());
      if (kind === 'receipt') {
        const cost = includeCost && line.unitCost.trim() ? parseAmount(line.unitCost) : null;
        return { id: line.id, productId: line.productId, variantId: line.variantId, delta: quantity, ...(cost === null ? {} : { unitCost: cost }) };
      }
      if (line.mode === 'count') {
        return { id: line.id, productId: line.productId, variantId: line.variantId, countedQuantity: quantity, reason: 'count' as const };
      }
      return {
        id: line.id,
        productId: line.productId,
        variantId: line.variantId,
        delta: line.mode === 'add' ? quantity : -quantity,
        reason: line.reason || 'other',
      };
    }),
  };
}

export function linesToTransfer(toBranchId: string, lines: readonly LineDraft[], note: string): TransferInput {
  return {
    toBranchId,
    ...(note.trim() ? { note: note.trim() } : {}),
    lines: lines.map((line) => ({ productId: line.productId, variantId: line.variantId, quantity: Number(line.quantity.trim()) })),
  };
}

/** Units the form moves, counting only valid quantities. */
export function totalUnits(lines: readonly LineDraft[]): number {
  return lines.reduce((total, line) => total + (wholeNumber(line.quantity) ?? 0), 0);
}

/** Cost of a receipt: units × unit cost of the lines that have one. */
export function receiptCost(lines: readonly LineDraft[]): number {
  return lines.reduce((total, line) => {
    const quantity = wholeNumber(line.quantity);
    const cost = parseAmount(line.unitCost);
    return quantity !== null && cost >= 0 ? total + quantity * cost : total;
  }, 0);
}
