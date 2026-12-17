import { describe, expect, it } from 'vitest';

import { auditEntryFromApi } from './http-audit-repository';

const base = { id: 'a1', entity: 'membership', entityId: 'm1', user: { id: 'u1', name: 'Carla Mamani' }, createdAt: '2026-12-16T21:31:00Z' };

describe('audit mapping', () => {
  it('names the backend actions as the panel does', () => {
    const added = auditEntryFromApi({ ...base, action: 'member.created', data: { email: 'ana@gmail.com', newAccount: true } });
    expect(added).toMatchObject({ action: 'member.invited', target: 'ana@gmail.com', actorName: 'Carla Mamani' });
    const cash = auditEntryFromApi({ ...base, entity: 'cash_session', action: 'cash_session.closed_with_difference', data: { difference: '-12.50' } });
    expect(cash).toMatchObject({ action: 'cash.closed_with_difference', amount: -12.5 });
  });

  it('counts the units of a stock adjustment and skips unknown actions', () => {
    const adjusted = auditEntryFromApi({
      ...base,
      entity: 'stock_movement',
      action: 'stock.adjusted',
      data: { lines: [{ delta: -1, reason: 'other', variantId: 'v1' }], branchId: 'b1' },
    });
    expect(adjusted).toMatchObject({ target: '1 producto', quantity: -1, branchId: 'b1' });
    expect(auditEntryFromApi({ ...base, action: 'business.updated', data: null })).toBeNull();
  });

  it('links a voided sale to its detail', () => {
    const voided = auditEntryFromApi({ ...base, entity: 'sale', entityId: 's1', action: 'sale.cancelled', data: { number: 7, reason: 'Error' } });
    expect(voided).toMatchObject({ target: '#0007', targetPath: 'ventas/s1', note: 'Error' });
  });
});
