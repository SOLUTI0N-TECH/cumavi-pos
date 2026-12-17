import { describe, expect, it } from 'vitest';

import type { ProductInput } from '../domain/product';
import { productBody, productFromApi, productSummaryFromApi, stockLevelQuery, type ApiProduct } from './http-catalog-repository';

const apiProduct = (overrides: Partial<ApiProduct> = {}): ApiProduct => ({
  id: 'p1',
  name: 'Bomber',
  slug: 'bomber',
  description: '',
  categoryId: 'c1',
  salePrice: 300,
  basePrice: 280,
  costPrice: 168,
  hasVariants: true,
  isActive: true,
  showOnline: true,
  sku: 'ROP-006',
  barcode: null,
  images: [{ id: 'i1', fileId: 'f1', url: 'http://api/full.webp', thumbUrl: 'http://api/thumb.webp' }],
  options: [{ name: 'Talla', values: ['M'] }],
  variants: [
    {
      id: 'v1',
      key: 'm',
      optionValues: { Talla: 'M' },
      price: 300,
      variantPrice: null,
      costPrice: 168,
      stock: 0,
      imageId: null,
      sku: 'ROP-006-M',
      barcode: null,
      isActive: true,
    },
  ],
  stock: 0,
  stockLevel: 'outOfStock',
  createdAt: '2026-12-12T00:00:00Z',
  ...overrides,
});

describe('catalog mapping', () => {
  it('lists with the branch price, the cover thumbnail and the panel stock level', () => {
    const summary = productSummaryFromApi(apiProduct());
    expect(summary).toMatchObject({ salePrice: 300, imageUrl: 'http://api/thumb.webp', variantCount: 1, stockLevel: 'out' });
  });

  it('edits the product own prices, not the branch ones', () => {
    const product = productFromApi(apiProduct());
    expect(product.salePrice).toBe(280);
    expect(product.variants[0]?.price).toBeNull();
    expect(product.stockLevel).toBe('out');
  });

  it('asks low and out together for "out" (the backend fails on out alone)', () => {
    expect(stockLevelQuery('out')).toBe('low,outOfStock');
    expect(stockLevelQuery('low')).toBe('low');
    expect(stockLevelQuery(undefined)).toBeUndefined();
  });

  it('sends only the fields the backend accepts, with the photo by file', () => {
    const input: ProductInput = {
      name: 'Bomber',
      categoryId: 'c1',
      description: '',
      salePrice: 280,
      showOnline: true,
      sku: null,
      barcode: null,
      options: [{ name: 'Talla', values: ['M'] }],
      variants: [
        { id: 'v1', key: 'm', optionValues: { Talla: 'M' }, price: null, costPrice: null, imageId: 'i1', sku: null, barcode: null, isActive: true },
      ],
    };
    const body = productBody(input, new Map([['i1', 'f1']]), new Map([['m', 3]]));
    expect(body.variants[0]).toEqual({
      optionValues: { Talla: 'M' },
      price: null,
      sku: null,
      barcode: null,
      imageFileId: 'f1',
      isActive: true,
      stock: 3,
    });
    expect(body).not.toHaveProperty('initialStock');
  });
});
