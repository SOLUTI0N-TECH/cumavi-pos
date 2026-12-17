import type { PaymentMethodType } from '@/panel/features/payment-methods/domain/payment-method';

// Cash sessions of the registers (docs/modulos/caja.md). The panel watches
// and audits them; opening, cash movements and closing happen in the POS.

export interface MethodTotal {
  methodId: string;
  /** Copied from the method when the sale was made. */
  name: string;
  type: PaymentMethodType;
  isCash: boolean;
  amount: number;
  /** Operations with the method; the backend's summary does not count them. */
  count?: number;
}

/** Live for an open session (`/summary`), frozen for a closed one (`close_snapshot`). */
export interface CashSummary {
  sales: { count: number; total: number; byMethod: MethodTotal[] };
  refunds: { count: number; total: number; byMethod: MethodTotal[] };
  cashIn: number;
  cashOut: number;
  /** CAJ-R4; only with cash.view_expected. */
  expectedAmount?: number | null;
}

export type CashSessionStatus = 'open' | 'closed';

export interface CashSession {
  id: string;
  branchId: string;
  cashRegisterId: string;
  cashRegisterName: string;
  status: CashSessionStatus;
  openedAt: string;
  openedBy: string;
  openingAmount: number;
  closedAt: string | null;
  closedBy: string | null;
  countedAmount: number | null;
  /** Set on close (CAJ-R6); only with cash.view_expected while open. */
  expectedAmount: number | null;
  difference: number | null;
  note: string | null;
  summary: CashSummary;
}

export type CashMovementType = 'in' | 'out';

export type CashMovementReason = 'change_fund' | 'expense' | 'withdrawal' | 'supplier_payment' | 'other';

export interface CashMovement {
  id: string;
  type: CashMovementType;
  amount: number;
  reason: CashMovementReason;
  description: string | null;
  /** Photo of the receipt, if one was taken. */
  photoUrl: string | null;
  userName: string;
  createdAt: string;
}

export interface CashSessionQuery {
  status?: CashSessionStatus;
  registerId?: string;
  /** `YYYY-MM-DD`, inclusive, by the opening day in Bolivia. */
  from?: string;
  to?: string;
  /** Only closed sessions whose counted cash differs from the expected. */
  withDifference?: boolean;
  cursor?: string;
  limit: number;
}

export interface CashSessionPage {
  items: CashSession[];
  nextCursor: string | null;
}

export interface CashRepository {
  /** Sessions of the branch the client carries, newest first. */
  listSessions(query: CashSessionQuery): Promise<CashSessionPage>;
  /** Open sessions of the branch with their live summary. */
  listOpen(): Promise<CashSession[]>;
  getSession(id: string): Promise<CashSession>;
  listMovements(sessionId: string): Promise<CashMovement[]>;
}

/** CAJ-R4: opening + cash sales − cash refunds + cash in − cash out. */
export function expectedCash(openingAmount: number, summary: Omit<CashSummary, 'expectedAmount'>): number {
  const cash = (totals: MethodTotal[]) =>
    totals.filter((total) => total.isCash).reduce((sum, total) => sum + total.amount, 0);
  return round(openingAmount + cash(summary.sales.byMethod) - cash(summary.refunds.byMethod) + summary.cashIn - summary.cashOut);
}

/** Counted − expected; positive is a surplus, negative a shortage. */
export function differenceOf(counted: number, expected: number): number {
  return round(counted - expected);
}

export type DifferenceLevel = 'exact' | 'small' | 'large';

/** Differences up to Bs 10 are usually change mistakes; larger ones deserve a look. */
export function differenceLevel(difference: number, smallLimit = 10): DifferenceLevel {
  if (Math.abs(difference) < 0.005) return 'exact';
  return Math.abs(difference) <= smallLimit ? 'small' : 'large';
}

/** Totals per method of several sessions (history footer). */
export function totalsOf(sessions: readonly CashSession[]): { sales: number; difference: number } {
  return sessions.reduce(
    (total, session) => ({
      sales: round(total.sales + session.summary.sales.total),
      difference: round(total.difference + (session.difference ?? 0)),
    }),
    { sales: 0, difference: 0 },
  );
}

function round(amount: number): number {
  return Math.round(amount * 100) / 100;
}
