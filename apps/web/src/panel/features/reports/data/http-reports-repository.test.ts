import { describe, expect, it } from 'vitest';

import type { ApiProduct } from '@/panel/features/catalog/data/http-catalog-repository';
import { shiftDay, stockValueRows, widened } from './http-reports-repository';

const product = (overrides: Partial<ApiProduct>): ApiProduct =>
  ({
    id: 'p1',
    name: 'Billetera',
    categoryId: 'cat-1',
    salePrice: 95,
    costPrice: 57,
    hasVariants: false,
    isActive: true,
    stock: 3,
    variants: [],
    ...overrides,
  }) as ApiProduct;

describe('reports from the API lists', () => {
  it('asks a day wider on each side (the backend filters by UTC dates)', () => {
    expect(shiftDay('2026-12-01', -1)).toBe('2026-11-30');
    expect(widened({ from: '2026-12-01', to: '2026-12-31' })).toEqual({ from: '2026-11-30', to: '2027-01-02' });
  });

  it('values the stock per variant, with the product cost when the variant has none', () => {
    const rows = stockValueRows(
      [
        product({}),
        product({
          id: 'p2',
          hasVariants: true,
          costPrice: 40,
          variants: [
            { id: 'v1', price: 120, costPrice: 60, stock: 2, isActive: true },
            { id: 'v2', price: 120, stock: 1, isActive: true },
            { id: 'v3', price: 120, stock: 9, isActive: false },
          ] as ApiProduct['variants'],
        }),
        product({ id: 'p3', isActive: false, stock: 50 }),
      ],
      'b1',
      () => 'Accesorios',
    );
    expect(rows).toEqual([
      { branchId: 'b1', categoryId: 'cat-1', categoryName: 'Accesorios', stock: 3, unitCost: 57, price: 95 },
      { branchId: 'b1', categoryId: 'cat-1', categoryName: 'Accesorios', stock: 2, unitCost: 60, price: 120 },
      { branchId: 'b1', categoryId: 'cat-1', categoryName: 'Accesorios', stock: 1, unitCost: 40, price: 120 },
    ]);
  });
});
