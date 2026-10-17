import { beforeEach, describe, expect, it } from 'vitest';

import { storeProblems } from '@/panel/features/online-store/domain/online-store';
import { resetMockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import { mockSalesState, resetMockSales } from '@/panel/features/sales/data/demo-sales';
import { MockOrdersRepository, mockOrdersState, resetMockOrders, simulateIncomingOrder } from '../data/mock-orders-repository';
import { applyEdit, canTransition, editProblem, isEditable, nextStatus, type OrdersRepository } from './order';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};

describe('order rules', () => {
  it('follows the transitions of ecommerce.md (ECO-R8)', () => {
    expect(canTransition('new', 'confirmed')).toBe(true);
    expect(canTransition('new', 'ready')).toBe(false);
    expect(canTransition('ready', 'delivered')).toBe(true);
    expect(canTransition('delivered', 'cancelled')).toBe(false);
    expect(nextStatus('confirmed')).toBe('ready');
    expect(nextStatus('ready')).toBeNull();
    expect(isEditable('ready')).toBe(false);
  });

  it('recomputes totals after an edit (ECO-R10)', () => {
    const line = (id: string, unitPrice: number, quantity: number) => ({
      id,
      productId: id,
      productName: id,
      variantId: id,
      variantLabel: '',
      sku: null,
      imageUrl: null,
      quantity,
      unitPrice,
      total: unitPrice * quantity,
    });
    const order = { lines: [line('a', 89.5, 2), line('b', 120, 1)] };
    expect(applyEdit(order, { lines: [{ id: 'a', quantity: 1 }], deliveryFee: 15 })).toMatchObject({
      subtotal: 89.5,
      total: 104.5,
    });
    expect(editProblem({ lines: [{ id: 'a', quantity: 0 }], deliveryFee: 0 })).toBe('emptyOrder');
    expect(editProblem({ lines: [{ id: 'a', quantity: 1.5 }], deliveryFee: 0 })).toBe('invalidStockQuantity');
    expect(editProblem({ lines: [{ id: 'a', quantity: 1 }], deliveryFee: -1 })).toBe('invalidDeliveryFee');
  });

  it('lists what keeps the store from selling', () => {
    const settings = {
      enabled: true,
      tagline: null,
      bannerUrl: null,
      whatsapp: null,
      deliveryNote: null,
      deliveryBranchId: null,
      acceptOrdersWhenClosed: true,
      showOutOfStock: false,
    };
    const branch = { id: 'c1', isActive: true, sellsOnline: true, deliveryEnabled: true };
    expect(storeProblems({ settings, branches: [branch], onlineMethods: 1 })).toEqual(['noDeliveryBranch']);
    expect(storeProblems({ settings: { ...settings, enabled: false, deliveryBranchId: 'c1' }, branches: [branch], onlineMethods: 0 })).toEqual([
      'disabled',
      'noOnlineMethod',
    ]);
  });
});

describe('MockOrdersRepository', () => {
  beforeEach(() => {
    resetMockPaymentMethods(BUSINESS);
    resetMockSales(BUSINESS);
    resetMockOrders(BUSINESS);
  });

  it('builds delivered orders from the sales that charged them (ECO-R9)', () => {
    const orders = mockOrdersState(BUSINESS);
    const sales = mockSalesState(BUSINESS);
    const delivered = orders.filter((order) => order.status === 'delivered');
    expect(delivered.length).toBeGreaterThan(0);
    for (const order of delivered) {
      const sale = sales.find((candidate) => candidate.id === order.saleId)!;
      expect(sale.orderNumber).toBe(`#${order.number}`);
    }
    const numbers = orders.map((order) => order.number);
    expect(new Set(numbers).size).toBe(numbers.length);
    expect(Math.min(...numbers)).toBe(1001);
  });

  it('moves an order through its states with a reason to cancel', async () => {
    const repository: OrdersRepository = new MockOrdersRepository(BUSINESS, 'branch-c1', 'Carla Mamani', noDelay);
    const board = await repository.list({ status: 'open', limit: 50 });
    const fresh = board.items.find((order) => order.status === 'new' && order.fulfillment === 'delivery')!;
    await expect(repository.setStatus(fresh.id, 'ready')).rejects.toMatchObject({ code: 'invalidOrderTransition' });
    const confirmed = await repository.setStatus(fresh.id, 'confirmed', { deliveryFee: 20 });
    expect(confirmed).toMatchObject({ status: 'confirmed', deliveryFee: 20, total: confirmed.subtotal + 20 });
    expect(confirmed.history.at(-1)).toMatchObject({ from: 'new', to: 'confirmed', by: 'Carla Mamani' });
    await expect(repository.setStatus(fresh.id, 'cancelled')).rejects.toMatchObject({ code: 'reasonRequired' });
    const edited = await repository.update(fresh.id, {
      lines: [{ id: confirmed.lines[0]!.id, quantity: 3 }],
      deliveryFee: 20,
    });
    expect(edited.lines).toHaveLength(1);
    expect(edited.total).toBeCloseTo(edited.lines[0]!.unitPrice * 3 + 20, 2);
  });

  it('shows a simulated order on the board of its branch', async () => {
    const repository = new MockOrdersRepository(BUSINESS, 'branch-c2', 'Jorge Choque', noDelay);
    const before = (await repository.list({ status: 'new', limit: 50 })).items.length;
    const order = simulateIncomingOrder(BUSINESS, 'branch-c2');
    const after = await repository.list({ status: 'new', limit: 50 });
    expect(after.items).toHaveLength(before + 1);
    expect(after.items[0]!.id).toBe(order.id);
  });
});
