import { describe, expect, it } from 'vitest';

import { customerBody, customerFromApi } from './http-customers-repository';

describe('customers mapping', () => {
  it('reads the document number and the source', () => {
    const customer = customerFromApi({
      id: 'c1',
      name: 'Cliente de prueba',
      phone: '70000000',
      email: null,
      docType: 'ci',
      docNumber: '1234567',
      invoiceName: null,
      address: null,
      note: null,
      source: 'onlineOrder',
      totals: { purchases: 1, spent: 130, lastPurchaseAt: '2026-12-15T22:12:00Z' },
      createdAt: '2026-12-15T22:01:00Z',
    });
    expect(customer).toMatchObject({ documentNumber: '1234567', source: 'online_order' });
    expect(customer.totals.spent).toBe(130);
  });

  it('sends the document number as the backend names it', () => {
    expect(customerBody({ name: 'Ana', documentNumber: '99' })).toEqual({ name: 'Ana', docNumber: '99' });
    expect(customerBody({ name: 'Ana' })).toEqual({ name: 'Ana' });
  });
});
