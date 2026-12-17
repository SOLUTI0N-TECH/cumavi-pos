import { describe, expect, it } from 'vitest';

import { purchaseBody, purchaseFromApi, supplierFromApi } from './http-purchases-repository';

const summary = {
  id: 'po1',
  displayNumber: 'OC-0001',
  status: 'partiallyReceived' as const,
  paymentStatus: 'partial' as const,
  closedWithPending: false,
  branch: { id: 'b1', name: 'Sopocachi' },
  supplier: { id: 's1', name: 'Textiles Andinos', phone: '71234567' },
  expectedDate: null,
  dueDate: '2026-12-30',
  total: 157,
  paidAmount: 50,
  amountDue: 157,
  balance: 107,
  unitsOrdered: 3,
  unitsReceived: 1,
  createdAt: '2026-12-16T21:34:00Z',
};

describe('purchases mapping', () => {
  it('reads the supplier tax id and its stats', () => {
    const supplier = supplierFromApi(
      {
        id: 's1',
        name: 'Textiles Andinos',
        nit: '1234567',
        contactName: null,
        phone: '71234567',
        email: null,
        address: null,
        note: null,
        isActive: true,
        createdAt: '2026-12-16T21:30:00Z',
      },
      { orderCount: 2, due: 107 },
    );
    expect(supplier).toMatchObject({ taxId: '1234567', orderCount: 2, due: 107 });
  });

  it('keys a simple product line by the product and reads who received', () => {
    const order = purchaseFromApi({
      ...summary,
      subtotal: 157,
      discountAmount: 0,
      taxAmount: 0,
      note: null,
      cancelReason: null,
      createdBy: { id: 'u1', name: 'Carla Mamani' },
      confirmedAt: '2026-12-16T21:35:00Z',
      cancelledAt: null,
      lines: [
        { id: 'l1', productId: 'p1', variantId: 'hidden', productName: 'Billetera', variantLabel: null, quantityOrdered: 1, quantityReceived: 1, unitCost: 57, discountAmount: 0 },
        { id: 'l2', productId: 'p2', variantId: 'v2', productName: 'Polera', variantLabel: 'M', quantityOrdered: 2, quantityReceived: 0, unitCost: 50, discountAmount: 0 },
      ],
      receipts: [{ id: 'r1', receivedAt: '2026-12-16T22:00:00Z', receivedBy: { name: 'Rosa' }, note: null, lines: [{ orderLineId: 'l1', quantity: 1 }] }],
      payments: [{ id: 'pay1', paidAt: '2026-12-16T22:05:00Z', amount: 50, method: { id: 'm1', name: 'Efectivo' }, reference: null, paidBy: { name: 'Carla Mamani' } }],
    });
    expect(order).toMatchObject({ number: 'OC-0001', status: 'partially_received', createdBy: 'Carla Mamani', paid: 50, closedAt: null });
    expect(order.lines.map((line) => line.variantId)).toEqual(['p1', 'v2']);
    expect(order.receipts[0]).toMatchObject({ userName: 'Rosa', lines: [{ orderLineId: 'l1', quantity: 1 }] });
    expect(order.payments[0]).toMatchObject({ methodName: 'Efectivo', userName: 'Carla Mamani' });
  });

  it('sends the amounts as the backend names them, with no line ids', () => {
    const body = purchaseBody({
      supplierId: 's1',
      branchId: 'b1',
      expectedDate: null,
      dueDate: null,
      note: null,
      discount: 5,
      tax: 0,
      lines: [
        { id: 'tmp', productId: 'p1', variantId: 'p1', quantity: 1, unitCost: 57, discount: 0 },
        { id: 'tmp2', productId: 'p2', variantId: 'v2', quantity: 2, unitCost: 50, discount: 0 },
      ],
    } as Parameters<typeof purchaseBody>[0]);
    expect(body).toMatchObject({ discountAmount: 5, taxAmount: 0 });
    expect(body.lines).toEqual([
      { productId: 'p1', quantity: 1, unitCost: 57, discountAmount: 0 },
      { productId: 'p2', variantId: 'v2', quantity: 2, unitCost: 50, discountAmount: 0 },
    ]);
  });
});
