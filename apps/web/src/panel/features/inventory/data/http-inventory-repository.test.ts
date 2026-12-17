import { describe, expect, it } from 'vitest';

import type { ApiProduct } from '@/panel/features/catalog/data/http-catalog-repository';
import { movementFromApi, stockRowsOf, variantLevel } from './http-inventory-repository';

const simple = {
  id: 'p1',
  name: 'Billetera',
  slug: 'billetera',
  description: '',
  categoryId: 'c1',
  salePrice: 95,
  basePrice: 95,
  hasVariants: false,
  isActive: true,
  showOnline: true,
  sku: 'ACC-005',
  barcode: null,
  images: [],
  options: [],
  variants: [],
  stock: 1,
  minStock: null,
  stockLevel: 'low',
  createdAt: '2026-12-12T00:00:00Z',
} satisfies ApiProduct & { minStock: number | null };

describe('inventory mapping', () => {
  it('follows the backend rule for low stock', () => {
    expect(variantLevel(0, null, 5)).toBe('out');
    expect(variantLevel(5, null, 5)).toBe('low');
    expect(variantLevel(8, 10, 5)).toBe('low');
    expect(variantLevel(8, null, 5)).toBe('ok');
  });

  it('gives a simple product one row keyed by its product id', () => {
    const [row, ...rest] = stockRowsOf(simple, 5);
    expect(rest).toHaveLength(0);
    expect(row).toMatchObject({ productId: 'p1', variantId: 'p1', variantLabel: '', stock: 1, stockLevel: 'low' });
  });

  it('reads movements of simple products and the backend type names', () => {
    const movement = movementFromApi({
      id: 'm1',
      productId: 'p1',
      productName: 'Billetera',
      variantId: null,
      variantLabel: null,
      delta: 2,
      stockAfter: 3,
      type: 'transferIn',
      reason: null,
      note: null,
      unitCost: null,
      sourceId: null,
      userName: 'Carla',
      createdAt: '2026-12-12T00:00:00Z',
    });
    expect(movement).toMatchObject({ variantId: 'p1', variantLabel: '', type: 'transfer_in' });
  });
});
