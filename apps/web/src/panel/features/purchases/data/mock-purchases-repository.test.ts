import { beforeEach, describe, expect, it } from 'vitest';

import { mockCashSessions } from '@/panel/features/cash/data/mock-cash-repository';
import { resetMockCatalog } from '@/panel/features/catalog/data/mock-catalog-repository';
import { MockInventoryRepository, resetMockInventory } from '@/panel/features/inventory/data/mock-inventory-repository';
import { MockSettingsRepository } from '@/panel/features/settings/data/mock-settings-repository';
import { resetMockPurchases } from './demo-purchases';
import { MockPurchasesRepository } from './mock-purchases-repository';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};
const purchases = (branchId = 'branch-c1') => new MockPurchasesRepository(BUSINESS, branchId, 'Rosa Condori', noDelay);
const inventory = (branchId = 'branch-c1') => new MockInventoryRepository(BUSINESS, branchId, 'Rosa Condori', noDelay);

beforeEach(() => {
  resetMockCatalog(BUSINESS);
  resetMockInventory(BUSINESS);
  resetMockPurchases(BUSINESS);
});

async function stockOf(variantId: string, branchId = 'branch-c1') {
  const { items } = await inventory(branchId).listStock({ page: 1, limit: 500 });
  return items.find((row) => row.variantId === variantId)!;
}

/** A confirmed order of 10 units at Bs 20 of the first variant with stock in C1. */
async function confirmedOrder() {
  const { items } = await inventory().listStock({ page: 1, limit: 1 });
  const variantId = items[0]!.variantId;
  const created = await purchases().createOrder(
    {
      supplierId: 'supplier-textiles',
      branchId: 'branch-c1',
      expectedDate: null,
      dueDate: null,
      note: null,
      discount: 0,
      tax: 0,
      lines: [{ id: 'line-1', productId: 'p-test', variantId, quantity: 10, unitCost: 20, discount: 0 }],
    },
    'key-1',
  );
  return { order: await purchases().confirmOrder(created.id), variantId };
}

describe('MockPurchasesRepository', () => {
  it('seeds orders that match the purchase movements of the stock history', async () => {
    const { items } = await purchases().listOrders({ page: 1, limit: 20 });
    expect(items.map((order) => order.status)).toEqual(
      expect.arrayContaining(['received', 'partially_received', 'confirmed', 'draft', 'cancelled']),
    );
    const third = await purchases().getOrder('purchase-seed-3');
    const { items: movements } = await inventory('branch-c2').listMovements({ type: 'purchase', limit: 50 });
    const ofThird = movements.filter((movement) => movement.sourceId === third.id);
    expect(ofThird.reduce((sum, movement) => sum + movement.delta, 0)).toBe(
      third.lines.reduce((sum, line) => sum + line.quantityReceived, 0),
    );
  });

  it('numbers new orders and replays the same key', async () => {
    const { order } = await confirmedOrder();
    expect(order).toMatchObject({ number: 'OC-0007', status: 'confirmed', total: 200, paymentStatus: 'unpaid' });
    const replay = await purchases().createOrder({} as never, 'key-1');
    expect(replay.id).toBe(order.id);
  });

  it('only edits drafts (COM-R1)', async () => {
    const { order } = await confirmedOrder();
    await expect(purchases().updateOrder(order.id, {} as never)).rejects.toMatchObject({ code: 'invalidPurchaseTransition' });
  });

  it('receives in parts, adds stock with the cost and rejects more than pending (COM-R3 to R5, §15)', async () => {
    const { order, variantId } = await confirmedOrder();
    const before = (await stockOf(variantId)).stock;
    const partial = await purchases().receive(order.id, { id: 'r1', lines: [{ orderLineId: 'line-1', quantity: 6 }] });
    expect(partial.status).toBe('partially_received');
    expect(await stockOf(variantId)).toMatchObject({ stock: before + 6, unitCost: 20 });
    await expect(
      purchases().receive(order.id, { id: 'r2', lines: [{ orderLineId: 'line-1', quantity: 5 }] }),
    ).rejects.toMatchObject({ code: 'receiveQuantityExceeded' });
    // A retried receipt never adds stock twice.
    await purchases().receive(order.id, { id: 'r1', lines: [{ orderLineId: 'line-1', quantity: 6 }] });
    expect((await stockOf(variantId)).stock).toBe(before + 6);
    const done = await purchases().receive(order.id, { id: 'r3', lines: [{ orderLineId: 'line-1', quantity: 4 }] });
    expect(done.status).toBe('received');
  });

  it('receives only in the destination branch', async () => {
    const { order } = await confirmedOrder();
    await expect(
      purchases('branch-c2').receive(order.id, { id: 'r1', lines: [{ orderLineId: 'line-1', quantity: 1 }] }),
    ).rejects.toMatchObject({ code: 'branchForbidden' });
  });

  it('averages the cost with the stock of the whole business in average mode', async () => {
    await new MockSettingsRepository(BUSINESS, noDelay).updateSettings({ costUpdateMode: 'average' });
    const { order, variantId } = await confirmedOrder();
    const before = await stockOf(variantId);
    await purchases().receive(order.id, { id: 'r1', lines: [{ orderLineId: 'line-1', quantity: 10 }] });
    const after = await stockOf(variantId);
    expect(after.unitCost).not.toBe(20);
    expect(after.unitCost).toBeGreaterThan(Math.min(before.unitCost ?? 0, 20) - 0.01);
    await new MockSettingsRepository(BUSINESS, noDelay).updateSettings({ costUpdateMode: 'last' });
  });

  it('takes payments up to the balance and from an open register (COM-R7, COM-R8)', async () => {
    const { order } = await confirmedOrder();
    const session = mockCashSessions(BUSINESS).find((candidate) => candidate.status === 'open' && candidate.branchId === 'branch-c1')!;
    await expect(
      purchases().pay(order.id, { id: 'p0', paymentMethodId: 'method-transfer', amount: 50 }),
    ).rejects.toMatchObject({ code: 'paymentReferenceRequired' });
    const paid = await purchases().pay(order.id, {
      id: 'p1',
      paymentMethodId: 'method-cash',
      amount: 50,
      fromCashSessionId: session.id,
    });
    expect(paid).toMatchObject({ paid: 50, paymentStatus: 'partial' });
    expect(paid.payments[0]).toMatchObject({ cashRegisterName: session.cashRegisterName });
    const after = mockCashSessions(BUSINESS).find((candidate) => candidate.id === session.id)!;
    expect(after.summary.cashOut - session.summary.cashOut).toBe(50);
    await expect(
      purchases().pay(order.id, { id: 'p2', paymentMethodId: 'method-qr', amount: 150.01, reference: 'x' }),
    ).rejects.toMatchObject({ code: 'paymentExceedsDue' });
    const settled = await purchases().pay(order.id, { id: 'p3', paymentMethodId: 'method-qr', amount: 150, reference: 'QR 1' });
    expect(settled.paymentStatus).toBe('paid');
  });

  it('closes with pending units and owes only what arrived (COM-R6)', async () => {
    const { order } = await confirmedOrder();
    await purchases().receive(order.id, { id: 'r1', lines: [{ orderLineId: 'line-1', quantity: 4 }] });
    await purchases().pay(order.id, { id: 'p1', paymentMethodId: 'method-qr', amount: 100, reference: 'QR 1' });
    await expect(purchases().cancel(order.id, 'No hay más')).rejects.toMatchObject({ code: 'paidMoreThanReceived' });
    const payables = await purchases().listPayables();
    expect(payables.find((payable) => payable.supplierId === 'supplier-textiles')?.orders.map((item) => item.id)).toContain(order.id);
  });

  it('keeps supplier names unique and lists what is owed to each one (COM-R9)', async () => {
    await expect(
      purchases().createSupplier('s-new', {
        name: 'textiles andinos',
        taxId: null,
        contactName: null,
        phone: null,
        email: null,
        address: null,
        note: null,
      }),
    ).rejects.toMatchObject({ code: 'supplierNameTaken' });
    const suppliers = await purchases().listSuppliers(true);
    expect(suppliers.find((supplier) => supplier.id === 'supplier-textiles')?.due).toBeGreaterThan(0);
    expect(suppliers.some((supplier) => !supplier.isActive)).toBe(true);
    expect((await purchases().listSuppliers(false)).every((supplier) => supplier.isActive)).toBe(true);
  });
});
