import { describe, expect, it } from 'vitest';

import { type ApiOrder, orderFromApi, orderSummaryFromApi } from './http-orders-repository';

const order: ApiOrder = {
  id: 'o1',
  number: 1001,
  branchId: 'b1',
  status: 'confirmed',
  fulfillment: 'pickup',
  source: 'whatsappImport',
  customer: { id: 'c1', name: 'Lucía Mamani', phone: '71112233', address: null, note: null },
  paymentMethod: { id: 'pm1', name: 'Transferencia', type: 'bankTransfer' },
  lines: [
    { id: 'l1', productId: 'p1', variantId: 'v1', productName: 'Bomber', variantLabel: 'M', unitPrice: 280, quantity: 1, lineTotal: 280 },
    { id: 'l2', productId: 'p2', variantId: null, productName: 'Gorra', variantLabel: null, unitPrice: 65, quantity: 2, lineTotal: 130 },
  ],
  subtotal: 410,
  deliveryFee: 0,
  total: 410,
  saleId: null,
  cancelReason: null,
  createdAt: '2026-12-11T22:36:00Z',
  updatedAt: '2026-12-11T22:40:00Z',
  history: [{ from: 'new', to: 'confirmed', at: '2026-12-11T22:40:00Z', byName: 'Carla Mamani', note: null }],
};

describe('orders mapping', () => {
  it('reads the order as the panel names it', () => {
    const mapped = orderFromApi(order);
    expect(mapped).toMatchObject({ source: 'whatsapp_import', customerId: 'c1', saleNumber: null });
    expect(mapped.paymentMethod.type).toBe('bank_transfer');
    expect(mapped.history[0]).toMatchObject({ from: 'new', to: 'confirmed', by: 'Carla Mamani' });
    // A simple product is keyed by the product, with no variant label.
    expect(mapped.lines[1]).toMatchObject({ variantId: 'p2', variantLabel: '', total: 130 });
  });

  it('sums the units and lists the first lines', () => {
    const summary = orderSummaryFromApi(order);
    expect(summary.units).toBe(3);
    expect(summary.firstLines).toEqual(['1 × Bomber (M)', '2 × Gorra']);
    expect(summary).not.toHaveProperty('history');
  });
});
