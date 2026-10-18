import { describe, expect, it } from 'vitest';

import type { CashSession } from '@/panel/features/cash/domain/cash';
import type { Sale, SaleLine } from '@/panel/features/sales/domain/sale';
import {
  agingBucket,
  cashReport,
  inventoryReport,
  marginReport,
  payablesAging,
  periodKey,
  periodsBetween,
  productsReport,
  rangeOf,
  salesReport,
} from './report';

const lookup = {
  categoryOf: (productId: string) => (productId === 'p-shoes' ? 'c-shoes' : 'c-clothes'),
  categoryName: (categoryId: string) => (categoryId === 'c-shoes' ? 'Calzado' : 'Ropa'),
};

const line = (fields: Partial<SaleLine>): SaleLine => ({
  id: 'l1',
  productId: 'p-shirt',
  productName: 'Polera',
  variantId: 'v-shirt',
  variantLabel: '',
  sku: null,
  quantity: 1,
  unitPrice: 100,
  discountShare: 0,
  total: 100,
  returnedQuantity: 0,
  unitCost: 40,
  ...fields,
});

/** Times at 15:00 in Bolivia (19:00 UTC) on the given day. */
const at = (day: string) => `${day}T19:00:00.000Z`;

const sale = (fields: Partial<Sale>): Sale =>
  ({
    id: 's1',
    number: '#0001',
    branchId: 'b1',
    soldAt: at('2026-10-14'),
    cashierName: 'Carla',
    status: 'completed',
    subtotal: 100,
    discount: 0,
    total: 100,
    refunded: 0,
    lines: [line({})],
    payments: [{ id: 'p', paymentMethodId: 'm-cash', name: 'Efectivo', type: 'cash', isCash: true, amount: 100, tendered: 100, reference: null }],
    returns: [],
    ...fields,
  }) as Sale;

const sales: Sale[] = [
  sale({}),
  sale({
    id: 's2',
    branchId: 'b2',
    soldAt: at('2026-10-15'),
    cashierName: 'Jorge',
    subtotal: 300,
    discount: 20,
    total: 280,
    lines: [line({ id: 'l2', productId: 'p-shoes', productName: 'Zapatillas', variantId: 'v-shoes', quantity: 2, unitPrice: 150, discountShare: 20, total: 280, unitCost: null })],
    payments: [{ id: 'p', paymentMethodId: 'm-qr', name: 'QR Simple', type: 'qr', isCash: false, amount: 280, tendered: null, reference: 'x' }],
  }),
  // Voided: never counts (REP-R2).
  sale({ id: 's3', status: 'cancelled', soldAt: at('2026-10-15') }),
  // Sold before the range, returned inside it: the refund counts on its day.
  sale({
    id: 's4',
    soldAt: at('2026-10-01'),
    status: 'returned',
    refunded: 100,
    returns: [
      {
        id: 'r1',
        saleId: 's4',
        saleNumber: '#0004',
        createdAt: at('2026-10-16'),
        userName: 'Carla',
        reason: 'Talla',
        refundMethodName: 'Efectivo',
        refundAmount: 100,
        lines: [{ saleLineId: 'l1', productName: 'Polera', variantLabel: '', quantity: 1, amount: 100, restock: true }],
      },
    ],
  }),
];

const query = { from: '2026-10-13', to: '2026-10-16' };

describe('periods', () => {
  it('groups days into Monday weeks and months', () => {
    expect(periodKey('2026-10-18', 'week')).toBe('2026-10-12');
    expect(periodKey('2026-10-12', 'week')).toBe('2026-10-12');
    expect(periodKey('2026-10-18', 'month')).toBe('2026-10');
    expect(periodsBetween('2026-10-10', '2026-10-13', 'day')).toEqual(['2026-10-10', '2026-10-11', '2026-10-12', '2026-10-13']);
    expect(periodsBetween('2026-09-29', '2026-10-13', 'week')).toEqual(['2026-09-28', '2026-10-05', '2026-10-12']);
  });

  it('turns presets into Bolivian date ranges', () => {
    expect(rangeOf('7d', '2026-10-17')).toEqual({ from: '2026-10-11', to: '2026-10-17' });
    expect(rangeOf('lastMonth', '2026-10-17')).toEqual({ from: '2026-09-01', to: '2026-09-30' });
    expect(rangeOf('thisMonth', '2026-10-17')).toEqual({ from: '2026-10-01', to: '2026-10-17' });
  });
});

describe('salesReport (REP-R1, REP-R2)', () => {
  const report = salesReport(sales, query, 'day', lookup);

  it('skips voided sales and subtracts returns on the day they happen', () => {
    expect(report.totals).toMatchObject({ count: 2, gross: 400, discounts: 20, refunds: 100, net: 280, units: 2, cancelledCount: 1 });
    expect(report.totals.average).toBe(140);
    expect(report.series.map((item) => [item.period, item.net])).toEqual([
      ['2026-10-13', 0],
      ['2026-10-14', 100],
      ['2026-10-15', 280],
      ['2026-10-16', -100],
    ]);
  });

  it('breaks the money down by branch, method, seller and category', () => {
    expect(report.byBranch).toEqual([
      { branchId: 'b2', count: 1, net: 280 },
      { branchId: 'b1', count: 1, net: 0 },
    ]);
    expect(report.byMethod).toEqual([
      { name: 'QR Simple', type: 'qr', count: 1, amount: 280 },
      { name: 'Efectivo', type: 'cash', count: 1, amount: 0 },
    ]);
    expect(report.bySeller.map((item) => item.name)).toEqual(['Jorge', 'Carla']);
    expect(report.byCategory).toEqual([
      { categoryId: 'c-shoes', name: 'Calzado', units: 2, net: 280 },
      { categoryId: 'c-clothes', name: 'Ropa', units: 0, net: 0 },
    ]);
  });

  it('filters by branch', () => {
    expect(salesReport(sales, { ...query, branchId: 'b2' }, 'day', lookup).totals.net).toBe(280);
  });
});

describe('products and margin (REP-R3)', () => {
  it('ranks variants and gives a margin only when every line has a cost', () => {
    const rows = productsReport(sales, { from: '2026-10-14', to: '2026-10-15' }, lookup, { sort: 'net', withCost: true });
    expect(rows.map((row) => [row.variantId, row.units, row.net, row.margin])).toEqual([
      ['v-shoes', 2, 280, null],
      ['v-shirt', 1, 100, 60],
    ]);
    expect(productsReport(sales, query, lookup, { sort: 'units', withCost: false })[0]).not.toHaveProperty('cost');
  });

  it('keeps sales without cost out of the margin', () => {
    const report = marginReport(sales, { from: '2026-10-14', to: '2026-10-15' }, 'day', lookup);
    expect(report.totals).toMatchObject({ net: 100, cost: 40, margin: 60, uncostedNet: 280 });
    expect(report.totals.rate).toBeCloseTo(0.6);
  });
});

describe('cashReport', () => {
  const session = (fields: Partial<CashSession>) =>
    ({
      id: 'cs',
      branchId: 'b1',
      cashRegisterId: 'r1',
      cashRegisterName: 'Caja 1',
      status: 'closed',
      openedBy: 'Carla',
      closedBy: 'Carla',
      closedAt: at('2026-10-14'),
      difference: 0,
      note: null,
      ...fields,
    }) as CashSession;

  it('sums surpluses and shortages of the closings of the range', () => {
    const report = cashReport(
      [
        session({}),
        session({ id: 'a', difference: -35.5, note: 'Revisar' }),
        session({ id: 'b', difference: 2 }),
        session({ id: 'c', status: 'open', closedAt: null, difference: null }),
        session({ id: 'd', closedAt: at('2026-09-01'), difference: -100 }),
      ],
      query,
    );
    expect(report.totals).toEqual({ sessions: 3, withDifference: 2, surplus: 2, shortage: 35.5, net: -33.5 });
    expect(report.differences.map((item) => item.id)).toEqual(['a', 'b']);
    expect(report.byCashier[0]).toMatchObject({ name: 'Carla', sessions: 3, shortage: 35.5, surplus: 2 });
  });
});

describe('inventoryReport', () => {
  it('values the stock at cost and at price, leaving uncosted units apart', () => {
    const report = inventoryReport([
      { branchId: 'b1', categoryId: 'c', categoryName: 'Ropa', stock: 3, unitCost: 10.5, price: 20 },
      { branchId: 'b2', categoryId: 'c', categoryName: 'Ropa', stock: 2, unitCost: null, price: 50 },
      { branchId: 'b2', categoryId: 'c', categoryName: 'Ropa', stock: -1, unitCost: 10, price: 20 },
    ]);
    expect(report.totals).toEqual({ units: 5, costValue: 31.5, retailValue: 160, uncostedUnits: 2 });
    expect(report.byBranch.find((item) => item.branchId === 'b2')).toMatchObject({ units: 2, costValue: 0, retailValue: 100 });
  });
});

describe('payablesAging', () => {
  it('buckets each balance by the days past its due date', () => {
    expect(['2026-10-20', '2026-10-17', '2026-10-16', '2026-09-17', '2026-09-16', '2026-08-01', null].map((day) => agingBucket(day, '2026-10-17'))).toEqual([
      'current',
      'current',
      'days1to30',
      'days1to30',
      'days31to60',
      'over60',
      'current',
    ]);
    const aging = payablesAging(
      [
        {
          supplierId: 's1',
          supplierName: 'Textiles',
          supplierPhone: null,
          due: 300,
          overdue: 100,
          nextDueDate: '2026-10-01',
          orders: [
            { id: 'a', number: 'OC-1', branchId: 'b1', total: 100, paid: 0, due: 100, dueDate: '2026-10-01' },
            { id: 'b', number: 'OC-2', branchId: 'b1', total: 200, paid: 0, due: 200, dueDate: null },
          ],
        },
      ],
      '2026-10-17',
    );
    expect(aging.totals).toEqual({ current: 200, days1to30: 100, days31to60: 0, over60: 0, total: 300 });
  });
});
