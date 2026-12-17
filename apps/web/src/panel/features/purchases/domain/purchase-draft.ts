import { parseAmount } from '@/panel/features/catalog/domain/product-draft';
import type { StockRow } from '@/panel/features/inventory/domain/stock';
import { lineNet, orderTotals, type PurchaseOrder, type PurchaseOrderInput } from './purchase';

// The purchase order form. Numbers stay as typed text until saving; errors
// use the backend codes (COM-R1, COM-R2) keyed by field.

export interface PurchaseLineDraft {
  /** Client id, kept as the order line id. */
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  /** Stock of the active branch when the line was added (a hint). */
  stock: number | null;
  quantity: string;
  unitCost: string;
  discount: string;
}

export interface PurchaseDraft {
  supplierId: string;
  branchId: string;
  expectedDate: string;
  dueDate: string;
  note: string;
  discount: string;
  tax: string;
  lines: PurchaseLineDraft[];
}

export type DraftErrors = Record<string, string>;

export function emptyDraft(branchId: string, supplierId = ''): PurchaseDraft {
  return { supplierId, branchId, expectedDate: '', dueDate: '', note: '', discount: '', tax: '', lines: [] };
}

export function orderToDraft(order: PurchaseOrder): PurchaseDraft {
  const amount = (value: number) => (value ? String(value) : '');
  return {
    supplierId: order.supplierId,
    branchId: order.branchId,
    expectedDate: order.expectedDate ?? '',
    dueDate: order.dueDate ?? '',
    note: order.note ?? '',
    discount: amount(order.discount),
    tax: amount(order.tax),
    lines: order.lines.map((line) => ({
      id: line.id,
      variantId: line.variantId,
      productId: line.productId,
      productName: line.productName,
      variantLabel: line.variantLabel,
      sku: line.sku,
      stock: null,
      quantity: String(line.quantity),
      unitCost: String(line.unitCost),
      discount: amount(line.discount),
    })),
  };
}

/** Adds a variant with its last cost; picking one already in the list adds one more unit. */
export function addPurchaseLine(lines: readonly PurchaseLineDraft[], row: StockRow, newId: () => string): PurchaseLineDraft[] {
  const existing = lines.find((line) => line.variantId === row.variantId);
  if (existing) {
    const current = wholeNumber(existing.quantity) ?? 0;
    return lines.map((line) => (line === existing ? { ...line, quantity: String(current + 1) } : line));
  }
  return [
    ...lines,
    {
      id: newId(),
      variantId: row.variantId,
      productId: row.productId,
      productName: row.productName,
      variantLabel: row.variantLabel,
      sku: row.sku,
      stock: row.stock,
      quantity: '1',
      unitCost: row.unitCost === null || row.unitCost === undefined ? '' : String(row.unitCost),
      discount: '',
    },
  ];
}

/** `?lineas=v1:6,v2:4` from the reorder list → variant id → units (invalid pairs are skipped). */
export function parseRequestedLines(text: string | null | undefined): Map<string, number> {
  const requested = new Map<string, number>();
  for (const pair of (text ?? '').split(',')) {
    const [variantId, quantity] = pair.split(':');
    if (variantId && quantity && /^\d{1,5}$/.test(quantity) && Number(quantity) > 0) requested.set(variantId, Number(quantity));
  }
  return requested;
}

/** Lines for the variants the reorder list asked for, in its order and with its quantities. */
export function linesFromRows(
  rows: readonly StockRow[],
  requested: ReadonlyMap<string, number>,
  newId: () => string,
): PurchaseLineDraft[] {
  return [...requested].flatMap(([variantId, quantity]) => {
    const row = rows.find((candidate) => candidate.variantId === variantId);
    if (!row) return [];
    const [line] = addPurchaseLine([], row, newId);
    return [{ ...line!, quantity: String(quantity) }];
  });
}

const wholeNumber = (value: string): number | null => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : null);

/** Empty money fields count as 0. */
const money = (value: string): number => (value.trim() ? parseAmount(value) : 0);
/** Not negative, at most two decimals. */
const validMoney = (value: number) =>
  Number.isFinite(value) && value >= 0 && Math.abs(Math.round(value * 100) - value * 100) < 1e-6;

/** Line total as typed; null while a number is not valid. */
export function draftLineTotal(line: PurchaseLineDraft): number | null {
  const quantity = wholeNumber(line.quantity);
  const unitCost = money(line.unitCost);
  const discount = money(line.discount);
  if (quantity === null || !validMoney(unitCost) || !validMoney(discount)) return null;
  return lineNet({ quantity, unitCost, discount });
}

/** Totals of the valid lines, to show while typing. */
export function draftTotals(draft: PurchaseDraft): { subtotal: number; discount: number; tax: number; total: number; units: number } {
  const lines = draft.lines.flatMap((line) => {
    const quantity = wholeNumber(line.quantity);
    return draftLineTotal(line) === null || quantity === null
      ? []
      : [{ quantity, unitCost: money(line.unitCost), discount: money(line.discount) }];
  });
  const discount = money(draft.discount);
  const tax = money(draft.tax);
  return {
    ...orderTotals({ lines, discount: validMoney(discount) ? discount : 0, tax: validMoney(tax) ? tax : 0 }),
    units: lines.reduce((sum, line) => sum + line.quantity, 0),
  };
}

/**
 * Errors per field: `supplierId`, `branchId`, `dueDate`, `discount`, `tax`,
 * `lines` and `<lineId>.quantity|unitCost|discount`.
 */
export function validateDraft(draft: PurchaseDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (!draft.supplierId) errors.supplierId = 'supplierRequired';
  if (!draft.branchId) errors.branchId = 'required';
  if (draft.lines.length === 0) errors.lines = 'emptyPurchaseOrder';
  for (const line of draft.lines) {
    const quantity = wholeNumber(line.quantity);
    if (quantity === null || quantity === 0) errors[`${line.id}.quantity`] = 'invalidStockQuantity';
    if (!line.unitCost.trim() || !validMoney(money(line.unitCost))) errors[`${line.id}.unitCost`] = 'negativeCostPrice';
    const discount = money(line.discount);
    if (!validMoney(discount)) errors[`${line.id}.discount`] = 'invalidDiscount';
    else if (quantity !== null && validMoney(money(line.unitCost)) && discount > quantity * money(line.unitCost)) {
      errors[`${line.id}.discount`] = 'invalidDiscount';
    }
  }
  const discount = money(draft.discount);
  if (!validMoney(discount) || discount > draftTotals(draft).subtotal) errors.discount = 'invalidDiscount';
  if (!validMoney(money(draft.tax))) errors.tax = 'invalidAmount';
  if (draft.dueDate && draft.expectedDate && draft.dueDate < draft.expectedDate) errors.dueDate = 'dueBeforeExpected';
  return errors;
}

/** Form → `POST /v1/purchase-orders`. Call only when `validateDraft` is empty. */
export function draftToInput(draft: PurchaseDraft): PurchaseOrderInput {
  return {
    supplierId: draft.supplierId,
    branchId: draft.branchId,
    expectedDate: draft.expectedDate || null,
    dueDate: draft.dueDate || null,
    note: draft.note.trim() || null,
    discount: money(draft.discount),
    tax: money(draft.tax),
    lines: draft.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      variantId: line.variantId,
      quantity: Number(line.quantity.trim()),
      unitCost: money(line.unitCost),
      discount: money(line.discount),
    })),
  };
}

/** Receipt quantities as typed, per order line; each one up to what is pending (COM-R3). */
export function receiptProblems(
  pending: readonly { id: string; pending: number }[],
  typed: Record<string, string>,
): { errors: Set<string>; units: number; empty: boolean } {
  const errors = new Set<string>();
  let units = 0;
  for (const line of pending) {
    const raw = typed[line.id]?.trim() ?? '';
    const value = raw === '' ? 0 : wholeNumber(raw);
    if (value === null || value > line.pending) errors.add(line.id);
    else units += value;
  }
  return { errors, units, empty: errors.size === 0 && units === 0 };
}
