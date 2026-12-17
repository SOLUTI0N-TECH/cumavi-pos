import type { ApiClient } from '@cumavi-pos/api-client';

import { methodTypeFromApi } from '@/panel/features/payment-methods/data/http-payment-methods-repository';
import type {
  CashMovement,
  CashMovementReason,
  CashRepository,
  CashSession,
  CashSessionPage,
  CashSessionQuery,
  CashSummary,
  MethodTotal,
} from '../domain/cash';

// ---------- the backend's shapes ----------

interface ApiMethodTotal {
  methodId: string;
  name: string;
  type: string;
  isCash: boolean;
  amount: number;
}

interface ApiSummary {
  sales: { count: number; byMethod: ApiMethodTotal[] };
  refunds: { count: number; byMethod: ApiMethodTotal[] };
  cashIn: number;
  cashOut: number;
  expectedAmount?: number | null;
}

interface ApiSession {
  id: string;
  branchId: string;
  cashRegister: { id: string; name: string };
  status: 'open' | 'closed';
  openedAt: string;
  openingAmount: number;
  openedBy: { id: string; name: string };
  closedAt: string | null;
  closedBy: { id: string; name: string } | null;
  countedAmount: number | null;
  expectedAmount: number | null;
  difference: number | null;
  closingNote: string | null;
  /** The summary frozen at closing; null while open. */
  snapshot: ApiSummary | null;
}

type ApiCashReason = 'changeFund' | 'expense' | 'withdrawal' | 'supplierPayment' | 'other';

interface ApiCashMovement {
  id: string;
  type: 'in' | 'out';
  amount: number;
  reason: ApiCashReason;
  description: string | null;
  photoUrl: string | null;
  userName: string;
  createdAt: string;
}

const REASON_FROM_API: Record<ApiCashReason, CashMovementReason> = {
  changeFund: 'change_fund',
  expense: 'expense',
  withdrawal: 'withdrawal',
  supplierPayment: 'supplier_payment',
  other: 'other',
};

const EMPTY_SUMMARY: CashSummary = {
  sales: { count: 0, total: 0, byMethod: [] },
  refunds: { count: 0, total: 0, byMethod: [] },
  cashIn: 0,
  cashOut: 0,
};

const totals = (byMethod: ApiMethodTotal[]): { total: number; byMethod: MethodTotal[] } => ({
  total: Math.round(byMethod.reduce((sum, method) => sum + method.amount, 0) * 100) / 100,
  byMethod: byMethod.map(({ methodId, name, type, isCash, amount }) => ({ methodId, name, type: methodTypeFromApi(type), isCash, amount })),
});

export function summaryFromApi(summary: ApiSummary): CashSummary {
  return {
    sales: { count: summary.sales.count, ...totals(summary.sales.byMethod) },
    refunds: { count: summary.refunds.count, ...totals(summary.refunds.byMethod) },
    cashIn: summary.cashIn,
    cashOut: summary.cashOut,
    ...(summary.expectedAmount !== undefined && { expectedAmount: summary.expectedAmount }),
  };
}

export function sessionFromApi(session: ApiSession, summary?: ApiSummary): CashSession {
  const source = summary ?? session.snapshot;
  return {
    id: session.id,
    branchId: session.branchId,
    cashRegisterId: session.cashRegister.id,
    cashRegisterName: session.cashRegister.name,
    status: session.status,
    openedAt: session.openedAt,
    openedBy: session.openedBy.name,
    openingAmount: session.openingAmount,
    closedAt: session.closedAt,
    closedBy: session.closedBy?.name ?? null,
    countedAmount: session.countedAmount,
    expectedAmount: summary?.expectedAmount ?? session.expectedAmount,
    difference: session.difference,
    note: session.closingNote,
    summary: source ? summaryFromApi(source) : EMPTY_SUMMARY,
  };
}

export function cashMovementFromApi(movement: ApiCashMovement): CashMovement {
  return {
    id: movement.id,
    type: movement.type,
    amount: movement.amount,
    reason: REASON_FROM_API[movement.reason] ?? 'other',
    description: movement.description,
    photoUrl: movement.photoUrl,
    userName: movement.userName,
    createdAt: movement.createdAt,
  };
}

/** `/v1/cash-sessions*` (B4), with the branch the client carries. */
export class HttpCashRepository implements CashRepository {
  constructor(private readonly api: ApiClient) {}

  async listSessions({ status, registerId, from, to, withDifference, cursor, limit }: CashSessionQuery): Promise<CashSessionPage> {
    const page = await this.api.get<{ items: ApiSession[]; nextCursor: string | null }>('/cash-sessions', {
      query: { status, registerId, from, to, cursor, limit },
    });
    let items = page.items.map((session) => sessionFromApi(session));
    // The backend has no filter for differences yet: keep them on this page.
    if (withDifference) items = items.filter((session) => session.difference !== null && session.difference !== 0);
    return { items, nextCursor: page.nextCursor };
  }

  async listOpen(): Promise<CashSession[]> {
    const { items } = await this.api.get<{ items: ApiSession[] }>('/cash-sessions', { query: { status: 'open', limit: 50 } });
    // An open session's totals live in /summary (CAJ-R4), one per register.
    return Promise.all(
      items.map(async (session) => sessionFromApi(session, await this.summary(session.id))),
    );
  }

  async getSession(id: string): Promise<CashSession> {
    const session = await this.api.get<ApiSession>(`/cash-sessions/${encodeURIComponent(id)}`);
    return sessionFromApi(session, session.status === 'open' ? await this.summary(id) : undefined);
  }

  async listMovements(sessionId: string): Promise<CashMovement[]> {
    const movements = await this.api.get<ApiCashMovement[]>(`/cash-sessions/${encodeURIComponent(sessionId)}/movements`);
    return movements.map(cashMovementFromApi);
  }

  private summary(id: string): Promise<ApiSummary> {
    return this.api.get<ApiSummary>(`/cash-sessions/${encodeURIComponent(id)}/summary`);
  }
}
