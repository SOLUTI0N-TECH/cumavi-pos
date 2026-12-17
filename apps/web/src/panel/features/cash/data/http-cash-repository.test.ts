import { describe, expect, it } from 'vitest';

import { cashMovementFromApi, summaryFromApi } from './http-cash-repository';

describe('cash mapping', () => {
  it('adds up the totals the backend gives by method', () => {
    const summary = summaryFromApi({
      sales: {
        count: 6,
        byMethod: [
          { methodId: 'a', name: 'Efectivo', type: 'cash', isCash: true, amount: 532 },
          { methodId: 'b', name: 'Transferencia', type: 'bankTransfer', isCash: false, amount: 347.5 },
        ],
      },
      refunds: { count: 0, byMethod: [] },
      cashIn: 0,
      cashOut: 0,
      expectedAmount: 657,
    });
    expect(summary.sales.total).toBe(879.5);
    expect(summary.sales.byMethod[1]).toEqual({ methodId: 'b', name: 'Transferencia', type: 'bank_transfer', isCash: false, amount: 347.5 });
    expect(summary.expectedAmount).toBe(657);
  });

  it('reads the reasons as the panel names them', () => {
    const movement = cashMovementFromApi({
      id: 'm1',
      type: 'out',
      amount: 50,
      reason: 'supplierPayment',
      description: null,
      photoUrl: null,
      userName: 'Ana',
      createdAt: '2026-12-12T00:00:00Z',
    });
    expect(movement.reason).toBe('supplier_payment');
  });
});
