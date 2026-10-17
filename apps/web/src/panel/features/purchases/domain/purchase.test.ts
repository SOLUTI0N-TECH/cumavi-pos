import { describe, expect, it } from 'vitest';

import {
  balanceOf,
  cancelOutcome,
  cancelProblem,
  daysUntil,
  effectiveUnitCosts,
  nextCost,
  orderActions,
  orderTotals,
  payablesOf,
  paymentStatusOf,
  type PurchaseLine,
  type PurchaseOrder,
  receivedTotal,
  statusAfterReceipt,
} from './purchase';
import { supplierNameTaken, supplierSchema, supplierWhatsApp } from './supplier';

const line = (fields: Partial<PurchaseLine>): PurchaseLine => ({
  id: 'l1',
  variantId: 'v1',
  productId: 'p1',
  productName: 'Polera',
  variantLabel: '',
  sku: null,
  quantity: 10,
  unitCost: 20,
  discount: 0,
  quantityReceived: 0,
  ...fields,
});

const order = (fields: Partial<PurchaseOrder>): PurchaseOrder =>
  ({
    id: 'po-1',
    number: 'OC-0001',
    status: 'confirmed',
    paymentStatus: 'unpaid',
    supplierId: 's1',
    supplierName: 'Textiles Andinos',
    supplierPhone: null,
    branchId: 'b1',
    lines: [line({})],
    subtotal: 200,
    discount: 0,
    tax: 0,
    total: 200,
    paid: 0,
    dueDate: null,
    ...fields,
  }) as PurchaseOrder;

describe('orderTotals (COM-R2)', () => {
  it('adds the lines net of their discount, then the global discount and the tax, in cents', () => {
    const totals = orderTotals({
      lines: [line({ quantity: 3, unitCost: 0.1 }), line({ quantity: 2, unitCost: 45.5, discount: 1 })],
      discount: 5,
      tax: 2.3,
    });
    expect(totals).toEqual({ subtotal: 90.3, discount: 5, tax: 2.3, total: 87.6 });
  });
});

describe('effectiveUnitCosts (COM-R4)', () => {
  it('spreads the global discount by the weight of each line', () => {
    const costs = effectiveUnitCosts({
      lines: [line({ id: 'a', quantity: 10, unitCost: 20 }), line({ id: 'b', quantity: 5, unitCost: 40, discount: 20 })],
      discount: 38,
    });
    // a: 200 of 380 → 20 off → 18 each; b: 180 of 380 → 18 off → 32.40 each.
    expect(costs.get('a')).toBe(18);
    expect(costs.get('b')).toBe(32.4);
  });
});

describe('nextCost (COM-R5)', () => {
  it('follows the cost update mode of the business', () => {
    const current = { cost: 10, stock: 10 };
    const incoming = { unitCost: 20, quantity: 10 };
    expect(nextCost('last', current, incoming)).toBe(20);
    // Acceptance criterion: 10 units at Bs 10 + 10 at Bs 20 → Bs 15.
    expect(nextCost('average', current, incoming)).toBe(15);
    expect(nextCost('manual', current, incoming)).toBe(10);
    expect(nextCost('average', { cost: null, stock: 0 }, incoming)).toBe(20);
  });
});

describe('order status', () => {
  it('moves to partially received and received with the units (COM-R6)', () => {
    expect(statusAfterReceipt([line({ quantityReceived: 0 })])).toBe('confirmed');
    expect(statusAfterReceipt([line({ quantityReceived: 6 })])).toBe('partially_received');
    expect(statusAfterReceipt([line({ quantityReceived: 10 })])).toBe('received');
  });

  it('recomputes the payment status (COM-R7)', () => {
    expect(paymentStatusOf(100, 0)).toBe('unpaid');
    expect(paymentStatusOf(100, 99.99)).toBe('partial');
    expect(paymentStatusOf(100, 100)).toBe('paid');
  });

  it('allows each action only in its status', () => {
    expect(orderActions(order({ status: 'draft' }))).toEqual({ edit: true, confirm: true, receive: false, cancel: true, pay: false });
    expect(orderActions(order({ status: 'partially_received' }))).toMatchObject({ edit: false, receive: true, cancel: true, pay: true });
    expect(orderActions(order({ status: 'received', paid: 200 }))).toMatchObject({ receive: false, cancel: false, pay: false });
    expect(orderActions(order({ status: 'cancelled' }))).toMatchObject({ cancel: false, pay: false });
  });
});

describe('cancelling (COM-R6)', () => {
  it('cancels an order without receipts and closes one with pending units', () => {
    expect(cancelOutcome(order({}))).toBe('cancel');
    expect(cancelOutcome(order({ lines: [line({ quantityReceived: 4 })] }))).toBe('close');
  });

  it('owes only the share of what arrived and blocks it when more was paid', () => {
    const partial = order({ lines: [line({ quantityReceived: 4 })], total: 200 });
    expect(receivedTotal(partial)).toBe(80);
    expect(cancelProblem({ ...partial, paid: 50 })).toBeNull();
    expect(cancelProblem({ ...partial, paid: 100 })).toBe('paidMoreThanReceived');
    expect(cancelProblem(order({ paid: 10 }))).toBe('paidMoreThanReceived');
  });
});

describe('payablesOf', () => {
  it('groups open balances by supplier, overdue first, and skips drafts, cancelled and paid orders', () => {
    const payables = payablesOf(
      [
        order({ id: 'a', number: 'OC-0001', supplierId: 's1', total: 300, paid: 100, dueDate: '2026-10-20' }),
        order({ id: 'b', number: 'OC-0002', supplierId: 's1', total: 50, paid: 0, dueDate: '2026-10-10' }),
        order({ id: 'c', number: 'OC-0003', supplierId: 's2', supplierName: 'Calzados', total: 80, dueDate: '2026-10-15' }),
        order({ id: 'd', supplierId: 's3', status: 'draft' }),
        order({ id: 'e', supplierId: 's3', status: 'cancelled' }),
        order({ id: 'f', supplierId: 's3', total: 70, paid: 70 }),
      ],
      '2026-10-17',
    );
    expect(payables.map((payable) => payable.supplierId)).toEqual(['s1', 's2']);
    expect(payables[0]).toMatchObject({ due: 250, overdue: 50, nextDueDate: '2026-10-10' });
    expect(payables[0]!.orders.map((item) => item.number)).toEqual(['OC-0002', 'OC-0001']);
    expect(balanceOf(order({ total: 0.3, paid: 0.1 }))).toBe(0.2);
    expect(daysUntil('2026-10-20', '2026-10-17')).toBe(3);
  });
});

describe('suppliers (COM-R9)', () => {
  it('compares names ignoring case and accents', () => {
    const suppliers = [{ id: 's1', name: 'Importadora Illampú' }] as never[];
    expect(supplierNameTaken(suppliers, 'importadora illampu')).toBe(true);
    expect(supplierNameTaken(suppliers, 'importadora illampu', 's1')).toBe(false);
  });

  it('accepts landlines but offers WhatsApp only to mobiles', () => {
    const base = { name: 'Textiles', taxId: '', contactName: '', email: '', address: '', note: '' };
    expect(supplierSchema.safeParse({ ...base, phone: '2245678' }).success).toBe(true);
    expect(supplierSchema.safeParse({ ...base, phone: '123' }).success).toBe(false);
    expect(supplierWhatsApp({ phone: '22456789' })).toBeNull();
    expect(supplierWhatsApp({ phone: '71234567' })).toBe('71234567');
  });
});
