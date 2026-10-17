import { beforeEach, describe, expect, it } from 'vitest';

import { mockCashSessions } from '@/panel/features/cash/data/mock-cash-repository';
import { resetMockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import { mockSalesState, resetMockSales } from '../data/demo-sales';
import { MockSalesRepository } from '../data/mock-sales-repository';
import { periodRange } from './periods';
import {
  cancelBlocker,
  changeOf,
  growth,
  netOf,
  normalizeSaleNumber,
  prorateDiscount,
  type SalesRepository,
  summaryOf,
} from './sale';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};

describe('sale rules', () => {
  it('prorates a discount by largest remainder like ventas.md §15 (VEN-R3)', () => {
    expect(prorateDiscount([89, 89], 10)).toEqual([5, 5]);
    expect(prorateDiscount([100, 50], 10)).toEqual([6.67, 3.33]);
    expect(prorateDiscount([10, 10, 10], 1)).toEqual([0.34, 0.33, 0.33]);
    expect(prorateDiscount([50], 0)).toEqual([0]);
  });

  it('computes change, net amounts and growth', () => {
    expect(changeOf({ amount: 168, tendered: 200 })).toBe(32);
    expect(changeOf({ amount: 68, tendered: null })).toBe(0);
    expect(netOf({ status: 'partially_returned', total: 178, refunded: 89 })).toBe(89);
    expect(netOf({ status: 'cancelled', total: 178, refunded: 0 })).toBe(0);
    expect(growth(120, 100)).toBeCloseTo(0.2);
    expect(growth(10, 0)).toBeNull();
    expect(summaryOf([{ status: 'completed', total: 100, refunded: 0 }, { status: 'cancelled', total: 50, refunded: 0 }])).toEqual({
      count: 1,
      net: 100,
      average: 100,
    });
  });

  it('blocks voids like the server (VEN-R8)', () => {
    const sale = { status: 'completed' as const, returns: [], cashSessionOpen: true };
    expect(cancelBlocker(sale)).toBeNull();
    expect(cancelBlocker({ ...sale, cashSessionOpen: false })).toBe('saleCancelWindowClosed');
    expect(cancelBlocker({ ...sale, status: 'cancelled' })).toBe('saleAlreadyCancelled');
  });

  it('reads sale numbers as typed', () => {
    expect(normalizeSaleNumber('19')).toBe('#0019');
    expect(normalizeSaleNumber(' #0019 ')).toBe('#0019');
    expect(normalizeSaleNumber('abc')).toBeNull();
  });

  it('builds the periods of Inicio', () => {
    expect(periodRange('today', '2026-10-17')).toEqual({
      from: '2026-10-17',
      to: '2026-10-17',
      previousFrom: '2026-10-16',
      previousTo: '2026-10-16',
    });
    expect(periodRange('week', '2026-10-17')).toMatchObject({ from: '2026-10-11', previousFrom: '2026-10-04', previousTo: '2026-10-10' });
    expect(periodRange('month', '2026-03-31')).toEqual({
      from: '2026-03-01',
      to: '2026-03-31',
      previousFrom: '2026-02-01',
      previousTo: '2026-02-28',
    });
  });
});

describe('demo sales', () => {
  beforeEach(() => {
    resetMockPaymentMethods(BUSINESS);
    resetMockSales(BUSINESS);
  });

  it('pay exactly their total and the cash sessions add them up (VEN-R4, CAJ-R4)', () => {
    const sales = mockSalesState(BUSINESS);
    expect(sales.length).toBeGreaterThan(50);
    for (const sale of sales) {
      const paid = sale.payments.reduce((sum, payment) => sum + payment.amount, 0);
      expect(Math.round(paid * 100)).toBe(Math.round(sale.total * 100));
      expect(sale.lines.reduce((sum, line) => sum + line.discountShare, 0)).toBeCloseTo(sale.discount, 2);
    }
    for (const session of mockCashSessions(BUSINESS)) {
      const live = sales.filter((sale) => sale.cashSessionId === session.id && sale.status !== 'cancelled');
      expect(session.summary.sales.total).toBeCloseTo(
        live.reduce((sum, sale) => sum + sale.total, 0),
        2,
      );
    }
  });

  it('voids only while the session is open and updates the open register (VEN-R8)', async () => {
    const repository: SalesRepository = new MockSalesRepository(BUSINESS, 'branch-c1', null, 'Valeria Quispe', noDelay);
    const sales = mockSalesState(BUSINESS).filter((sale) => sale.branchId === 'branch-c1');
    const closed = sales.find((sale) => !sale.cashSessionOpen && sale.status === 'completed')!;
    await expect(repository.cancel(closed.id, 'Error', 'k1')).rejects.toMatchObject({ code: 'saleCancelWindowClosed' });
    const open = sales.find((sale) => sale.cashSessionOpen && sale.status === 'completed')!;
    await expect(repository.cancel(open.id, ' ', 'k2')).rejects.toMatchObject({ code: 'reasonRequired' });
    const before = mockCashSessions(BUSINESS).find((session) => session.id === open.cashSessionId)!.summary.sales.total;
    const cancelled = await repository.cancel(open.id, 'Se cobró dos veces', 'k3');
    expect(cancelled).toMatchObject({ status: 'cancelled', cancelledBy: 'Valeria Quispe' });
    const after = mockCashSessions(BUSINESS).find((session) => session.id === open.cashSessionId)!.summary.sales.total;
    expect(after).toBeCloseTo(before - open.total, 2);
  });

  it('shows only their own sales to a cashier and totals the filter', async () => {
    const own = new MockSalesRepository(BUSINESS, 'branch-c1', 'Carla Mamani', 'Carla Mamani', noDelay);
    const page = await own.list({ limit: 500 });
    expect(page.items.every((sale) => sale.cashierName === 'Carla Mamani')).toBe(true);
    expect(page.totals.count).toBe(page.items.length);
  });
});
