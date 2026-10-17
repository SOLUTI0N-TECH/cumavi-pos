import { beforeEach, describe, expect, it } from 'vitest';

import { resetMockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import { mockSalesState, resetMockSales } from '@/panel/features/sales/data/demo-sales';
import { MockCustomersRepository, resetMockCustomers } from '../data/mock-customers-repository';
import {
  changedFields,
  type CustomersRepository,
  customerSchema,
  emptyCustomerForm,
  formToCustomerInput,
  totalsOf,
  whatsappLink,
} from './customer';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};
const input = (overrides = {}) =>
  formToCustomerInput(customerSchema.parse({ ...emptyCustomerForm(), name: 'Carlos Quisbert', ...overrides }));

describe('customer form', () => {
  it('validates with the rules of clientes.md (CLI-R1)', () => {
    const problems = (fields: object) =>
      customerSchema.safeParse({ ...emptyCustomerForm(), ...fields }).error?.issues.map((issue) => issue.message) ?? [];
    expect(problems({ name: 'C' })).toEqual(['customerNameTooShort']);
    expect(problems({ name: 'Carlos', phone: '2412345' })).toEqual(['invalidMobileNumber']);
    expect(problems({ name: 'Carlos', email: 'carlos@' })).toEqual(['invalidEmail']);
    expect(problems({ name: 'Carlos', phone: '+591 7123 4567', email: 'c@x.bo' })).toEqual([]);
  });

  it('stores empty fields as null and the phone as its 8 digits', () => {
    expect(input({ phone: '+591 7123-4567', email: ' Carlos@Mail.com ', documentNumber: 'abc-123' })).toEqual({
      name: 'Carlos Quisbert',
      phone: '71234567',
      email: 'carlos@mail.com',
      documentNumber: 'ABC-123',
      invoiceName: null,
      address: null,
      note: null,
    });
    expect(changedFields(input(), input({ note: 'VIP' }))).toEqual({ note: 'VIP' });
  });

  it('totals only sales that were not voided, net of returns (CLI-R4)', () => {
    expect(
      totalsOf([
        { status: 'completed', total: 100, refunded: 0, soldAt: '2026-10-01T15:00:00Z' },
        { status: 'partially_returned', total: 200, refunded: 50, soldAt: '2026-10-05T15:00:00Z' },
        { status: 'cancelled', total: 999, refunded: 0, soldAt: '2026-10-09T15:00:00Z' },
      ]),
    ).toEqual({ spent: 250, purchases: 2, lastPurchaseAt: '2026-10-05T15:00:00Z' });
    expect(whatsappLink('7123 4567', 'Hola')).toBe('https://wa.me/59171234567?text=Hola');
  });
});

describe('MockCustomersRepository', () => {
  beforeEach(() => {
    resetMockPaymentMethods(BUSINESS);
    resetMockSales(BUSINESS);
    resetMockCustomers(BUSINESS);
  });

  it('adds up the demo sales of every branch for each customer', async () => {
    const repository = new MockCustomersRepository(BUSINESS, noDelay);
    const maria = await repository.get('customer-1');
    const sales = mockSalesState(BUSINESS).filter((sale) => sale.customerId === 'customer-1');
    expect(maria.totals).toEqual(totalsOf(sales));
    const page = await repository.list({ sort: 'spent', page: 1, limit: 20 });
    const spent = page.items.map((customer) => customer.totals.spent);
    expect(spent).toEqual([...spent].sort((a, b) => b - a));
    expect((await repository.list({ q: '7345', page: 1, limit: 20 })).items.map((customer) => customer.name)).toEqual([
      'Lucía Rojas',
    ]);
  });

  it('keeps phones unique, creates idempotently and deletes logically (CLI-R1, CLI-R3)', async () => {
    const repository: CustomersRepository = new MockCustomersRepository(BUSINESS, noDelay);
    await expect(repository.create('new-1', input({ phone: '71234567' }))).rejects.toMatchObject({
      code: 'customerPhoneTaken',
    });
    const created = await repository.create('new-2', input({ phone: '77777777' }));
    expect(await repository.create('new-2', input({ name: 'Otro nombre' }))).toMatchObject({ id: created.id, name: 'Carlos Quisbert' });
    await repository.remove('customer-1');
    await expect(repository.get('customer-1')).rejects.toMatchObject({ code: 'customerNotFound' });
    // The deleted customer's phone is free again.
    await expect(repository.update('new-2', { phone: '71234567' })).resolves.toMatchObject({ phone: '71234567' });
  });
});
