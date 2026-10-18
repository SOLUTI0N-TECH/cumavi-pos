import { ApiError } from '@cumavi-pos/api-client';

import { mockSalesState } from '@/panel/features/sales/data/demo-sales';
import type { Sale } from '@/panel/features/sales/domain/sale';
import { mockDelay } from '@/panel/shared/mock-delay';
import { boliviaDate } from '@/panel/shared/mock-time';
import {
  type CashMovement,
  type CashRepository,
  type CashSession,
  type CashSessionPage,
  type CashSessionQuery,
  type CashSummary,
  differenceOf,
  expectedCash,
  type MethodTotal,
} from '../domain/cash';
import { demoSessionSkeletons, type SessionSkeleton } from './demo-sessions';

// Demo cash sessions (the skeletons of demo-sessions.ts) with totals computed
// from the demo sales of each session (CAJ-R4): an open session's summary is
// live, a closed one is frozen at closing with its count (CAJ-R6).

const round = (amount: number) => Math.round(amount * 100) / 100;

function addTo(totals: Map<string, MethodTotal>, total: Omit<MethodTotal, 'count'>): void {
  const current = totals.get(total.methodId);
  totals.set(total.methodId, {
    ...total,
    amount: round((current?.amount ?? 0) + total.amount),
    count: (current?.count ?? 0) + 1,
  });
}

/** CAJ-R4 inputs of one session: its sales (not voided) and the refunds paid from it. */
export function summaryOfSession(skeleton: SessionSkeleton, sales: readonly Sale[]): Omit<CashSummary, 'expectedAmount'> {
  const ofSession = sales.filter((sale) => sale.cashSessionId === skeleton.id);
  const live = ofSession.filter((sale) => sale.status !== 'cancelled');
  const salesByMethod = new Map<string, MethodTotal>();
  for (const payment of live.flatMap((sale) => sale.payments)) {
    addTo(salesByMethod, {
      methodId: payment.paymentMethodId,
      name: payment.name,
      type: payment.type,
      isCash: payment.isCash,
      amount: payment.amount,
    });
  }
  const refundsByMethod = new Map<string, MethodTotal>();
  const refunds = live.flatMap((sale) => sale.returns);
  for (const refund of refunds) {
    const payment = live
      .find((sale) => sale.id === refund.saleId)
      ?.payments.find((candidate) => candidate.name === refund.refundMethodName);
    addTo(refundsByMethod, {
      methodId: payment?.paymentMethodId ?? refund.refundMethodName,
      name: refund.refundMethodName,
      type: payment?.type ?? 'cash',
      isCash: payment?.isCash ?? true,
      amount: refund.refundAmount,
    });
  }
  const byMethod = [...salesByMethod.values()];
  const refundTotals = [...refundsByMethod.values()];
  return {
    sales: { count: live.length, total: round(byMethod.reduce((sum, total) => sum + total.amount, 0)), byMethod },
    refunds: {
      count: refunds.length,
      total: round(refundTotals.reduce((sum, total) => sum + total.amount, 0)),
      byMethod: refundTotals,
    },
    cashIn: round(skeleton.movements.filter((movement) => movement.type === 'in').reduce((sum, item) => sum + item.amount, 0)),
    cashOut: round(skeleton.movements.filter((movement) => movement.type === 'out').reduce((sum, item) => sum + item.amount, 0)),
  };
}

function sessionOf(skeleton: SessionSkeleton, sales: readonly Sale[]): CashSession {
  const base = summaryOfSession(skeleton, sales);
  const expected = expectedCash(skeleton.openingAmount, base);
  const counted = skeleton.open ? null : round(expected + skeleton.miss);
  return {
    id: skeleton.id,
    branchId: skeleton.branchId,
    cashRegisterId: skeleton.cashRegisterId,
    cashRegisterName: skeleton.cashRegisterName,
    status: skeleton.open ? 'open' : 'closed',
    openedAt: skeleton.openedAt,
    openedBy: skeleton.openedBy,
    openingAmount: skeleton.openingAmount,
    closedAt: skeleton.closedAt,
    closedBy: skeleton.closedBy,
    countedAmount: counted,
    expectedAmount: expected,
    difference: counted === null ? null : differenceOf(counted, expected),
    note: skeleton.note,
    summary: { ...base, expectedAmount: expected },
  };
}

const settled = new WeakSet<SessionSkeleton>();

/**
 * The skeletons are drawn before their sales, so a demo withdrawal could take
 * more cash than the register had: cap it to leave Bs 100, or drop it.
 */
function settledSkeletons(businessId: string): SessionSkeleton[] {
  const skeletons = demoSessionSkeletons(businessId);
  const sales = mockSalesState(businessId);
  for (const skeleton of skeletons.filter((candidate) => !settled.has(candidate))) {
    settled.add(skeleton);
    const withdrawal = skeleton.movements.find((movement) => movement.reason === 'withdrawal');
    if (!withdrawal) continue;
    const available = expectedCash(skeleton.openingAmount, summaryOfSession(skeleton, sales)) + withdrawal.amount;
    const amount = Math.min(withdrawal.amount, Math.floor((available - 100) / 50) * 50);
    if (amount > 0) withdrawal.amount = amount;
    else skeleton.movements.splice(skeleton.movements.indexOf(withdrawal), 1);
  }
  return skeletons;
}

/** Sessions of a business as the API would answer them now (open ones recomputed on every read). */
export function mockCashSessions(businessId: string): CashSession[] {
  const sales = mockSalesState(businessId);
  return settledSkeletons(businessId).map((skeleton) => sessionOf(skeleton, sales));
}

/**
 * COM-R8 in the demo: a supplier payment taken from an open register becomes a
 * `supplier_payment` cash out of that session, so its expected cash goes down.
 */
export function mockCashOut(
  businessId: string,
  sessionId: string,
  movement: { amount: number; description: string; userName: string },
): { cashRegisterName: string } {
  const skeleton = settledSkeletons(businessId).find((candidate) => candidate.id === sessionId);
  if (!skeleton?.open) throw new ApiError({ status: 409, code: 'cashSessionNotOpen', message: 'cashSessionNotOpen' });
  const expected = expectedCash(skeleton.openingAmount, summaryOfSession(skeleton, mockSalesState(businessId)));
  if (expected < movement.amount) {
    throw new ApiError({ status: 409, code: 'insufficientCash', message: 'insufficientCash', details: { available: expected } });
  }
  skeleton.movements.push({
    id: `cash-movement-${skeleton.id}-${skeleton.movements.length + 1}`,
    type: 'out',
    amount: movement.amount,
    reason: 'supplier_payment',
    description: movement.description,
    photoUrl: null,
    userName: movement.userName,
    createdAt: new Date().toISOString(),
  });
  return { cashRegisterName: skeleton.cashRegisterName };
}

export class MockCashRepository implements CashRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async listSessions(query: CashSessionQuery): Promise<CashSessionPage> {
    await this.delay();
    const matching = this.ofBranch()
      .filter((session) => !query.status || session.status === query.status)
      .filter((session) => !query.registerId || session.cashRegisterId === query.registerId)
      .filter((session) => !query.from || boliviaDate(session.openedAt) >= query.from)
      .filter((session) => !query.to || boliviaDate(session.openedAt) <= query.to)
      .filter((session) => !query.withDifference || (session.difference ?? 0) !== 0)
      .sort((a, b) => b.openedAt.localeCompare(a.openedAt));
    const start = Number(query.cursor ?? 0) || 0;
    const next = start + query.limit;
    return { items: matching.slice(start, next), nextCursor: next < matching.length ? String(next) : null };
  }

  async listOpen(): Promise<CashSession[]> {
    await this.delay();
    return this.ofBranch()
      .filter((session) => session.status === 'open')
      .sort((a, b) => a.cashRegisterName.localeCompare(b.cashRegisterName, 'es'));
  }

  async getSession(id: string): Promise<CashSession> {
    await this.delay();
    const found = mockCashSessions(this.businessId).find((session) => session.id === id);
    if (!found) throw new ApiError({ status: 404, code: 'cashSessionNotFound', message: 'cashSessionNotFound' });
    return found;
  }

  async listMovements(sessionId: string): Promise<CashMovement[]> {
    await this.delay();
    const skeleton = settledSkeletons(this.businessId).find((session) => session.id === sessionId);
    if (!skeleton) throw new ApiError({ status: 404, code: 'cashSessionNotFound', message: 'cashSessionNotFound' });
    return skeleton.movements.map((movement) => ({ ...movement }));
  }

  private ofBranch(): CashSession[] {
    return mockCashSessions(this.businessId).filter((session) => session.branchId === this.branchId);
  }
}
