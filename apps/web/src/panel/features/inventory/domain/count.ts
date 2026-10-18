import { normalizeCode } from '@/panel/features/catalog/domain/codes';

// Inventory counts (docs/modulos/inventario.md, B10): a CI-0001 document per
// branch. Starting it freezes the expected stock of each variant (INV-R10);
// people type or scan what they find; applying turns each difference into a
// `count` adjustment (INV-R12). Rules INV-R10 to INV-R13 are proposals.

export type CountStatus = 'in_progress' | 'applied' | 'cancelled';

export const COUNT_STATUSES: readonly CountStatus[] = ['in_progress', 'applied', 'cancelled'];

export interface CountLine {
  id: string;
  variantId: string;
  productId: string;
  productName: string;
  variantLabel: string;
  sku: string | null;
  barcode: string | null;
  /** INV-R10: stock of the branch when the count started. */
  expected: number;
  /** Null while not counted. */
  counted: number | null;
  /** With product.view_cost, to value the differences. */
  unitCost?: number | null;
}

export interface InventoryCount {
  id: string;
  /** `CI-0001`, per business. */
  number: string;
  status: CountStatus;
  branchId: string;
  /** Scope: one category, or every product when null. */
  categoryId: string | null;
  categoryName: string | null;
  note: string | null;
  lines: CountLine[];
  createdBy: string;
  createdAt: string;
  updatedAt: string;
  appliedAt: string | null;
  appliedBy: string | null;
  cancelledAt: string | null;
}

export interface CountSummary {
  id: string;
  number: string;
  status: CountStatus;
  branchId: string;
  categoryName: string | null;
  lines: number;
  counted: number;
  /** Lines whose count differs from the expected stock. */
  withDifference: number;
  createdBy: string;
  createdAt: string;
  appliedAt: string | null;
}

export interface CountInput {
  categoryId?: string;
  note?: string;
}

export interface CountsRepository {
  /** Counts of the active branch, newest first. */
  listCounts(): Promise<CountSummary[]>;
  getCount(id: string): Promise<InventoryCount>;
  /** INV-R11: one count in progress per branch (`countInProgress`). */
  createCount(input: CountInput, idempotencyKey: string): Promise<InventoryCount>;
  /** Saves what was counted so far; null clears a line. */
  saveCount(id: string, lines: { lineId: string; counted: number | null }[]): Promise<InventoryCount>;
  /** INV-R12 (stock.count_apply). */
  applyCount(id: string): Promise<InventoryCount>;
  cancelCount(id: string): Promise<InventoryCount>;
}

export function differenceOf(line: Pick<CountLine, 'expected' | 'counted'>): number | null {
  return line.counted === null ? null : line.counted - line.expected;
}

export interface CountProgress {
  lines: number;
  counted: number;
  withDifference: number;
  /** Units found over the expected stock. */
  surplus: number;
  /** Units missing. */
  shortage: number;
  /** Bs of the net difference, over the lines that have a cost; null without costs. */
  value: number | null;
}

export function countProgress(lines: readonly CountLine[]): CountProgress {
  let value = 0;
  let valued = false;
  const progress = { lines: lines.length, counted: 0, withDifference: 0, surplus: 0, shortage: 0 };
  for (const line of lines) {
    const difference = differenceOf(line);
    if (difference === null) continue;
    progress.counted += 1;
    if (difference === 0) continue;
    progress.withDifference += 1;
    if (difference > 0) progress.surplus += difference;
    else progress.shortage -= difference;
    if (line.unitCost !== null && line.unitCost !== undefined) {
      valued = true;
      value += difference * Math.round(line.unitCost * 100);
    }
  }
  return { ...progress, value: valued ? value / 100 : null };
}

/**
 * INV-R12: what applying does to each counted line with a difference. The
 * difference is against the frozen expected stock and is added to today's
 * stock, so what was sold while counting is not lost. Uncounted lines stay
 * as they are (INV-R13).
 */
export function adjustmentsOf(lines: readonly CountLine[]): { lineId: string; variantId: string; delta: number }[] {
  return lines.flatMap((line) => {
    const difference = differenceOf(line);
    return difference ? [{ lineId: line.id, variantId: line.variantId, delta: difference }] : [];
  });
}

/** Line a scanned or typed code belongs to: exact SKU or barcode. */
export function lineForCode(lines: readonly CountLine[], code: string): CountLine | null {
  const wanted = normalizeCode(code);
  if (!wanted) return null;
  return lines.find((line) => line.sku === wanted || line.barcode === wanted) ?? null;
}

/** Typed counts → values; empty is "not counted", anything else must be a whole number. */
export function parseCounts(
  typed: Record<string, string>,
): { values: Record<string, number | null>; invalid: Set<string> } {
  const values: Record<string, number | null> = {};
  const invalid = new Set<string>();
  for (const [lineId, raw] of Object.entries(typed)) {
    const text = raw.trim();
    if (text === '') values[lineId] = null;
    else if (/^\d+$/.test(text)) values[lineId] = Number(text);
    else invalid.add(lineId);
  }
  return { values, invalid };
}
