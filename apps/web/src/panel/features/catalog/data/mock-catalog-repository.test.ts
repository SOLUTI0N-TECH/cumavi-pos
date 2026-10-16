import { beforeEach, describe, expect, it } from 'vitest';

import type { ProductInput } from '../domain/product';
import { MockCategoriesRepository, MockProductsRepository, resetMockCatalog } from './mock-catalog-repository';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};
const products = (branchId = 'branch-c1') => new MockProductsRepository(BUSINESS, branchId, noDelay);
const categories = () => new MockCategoriesRepository(BUSINESS, noDelay);

const simpleInput = (overrides: Partial<ProductInput> = {}): ProductInput => ({
  name: 'Cinturón de cuero',
  categoryId: 'accessories',
  description: '',
  salePrice: 120,
  showOnline: true,
  sku: null,
  barcode: null,
  options: [],
  variants: [],
  ...overrides,
});

beforeEach(() => resetMockCatalog(BUSINESS));

describe('MockProductsRepository', () => {
  it('lists the demo catalog with the stock and price of the active branch', async () => {
    const page = await products().list({ page: 1, limit: 50 });
    expect(page.total).toBe(14);
    const running = page.items.find((item) => item.id === 'p-012')!;
    const runningInC2 = (await products('branch-c2').list({ q: 'running', page: 1, limit: 50 })).items[0]!;
    expect(running.salePrice).toBe(420);
    expect(runningInC2.salePrice).toBe(450);
    expect(runningInC2.stock).toBeLessThan(running.stock);
  });

  it('searches names, variant values and codes ignoring accents', async () => {
    expect((await products().list({ q: 'chamarra', page: 1, limit: 50 })).total).toBe(2);
    expect((await products().list({ q: 'cal-001-roj-38', page: 1, limit: 50 })).items[0]?.id).toBe('p-001');
    expect((await products().list({ q: 'azul', page: 1, limit: 50 })).total).toBeGreaterThan(0);
  });

  it('creates a product with initial stock and rejects codes in use (PRO-R7, PRO-R10)', async () => {
    const created = await products().create(
      simpleInput({ sku: 'ACC-099', initialStock: [{ branchId: 'branch-c1', variantKey: 'default', quantity: 7 }] }),
      [],
    );
    expect(created.stock).toBe(7);
    expect((await products('branch-c2').get(created.id)).stock).toBe(0);
    await expect(products().create(simpleInput({ sku: 'cal-001' }), [])).rejects.toMatchObject({
      code: 'productCodeTaken',
      details: { code: 'CAL-001' },
    });
  });

  it('keeps variant ids and stock when editing (PRO-R4, PRO-R10)', async () => {
    const before = await products().get('p-003');
    const input: ProductInput = {
      ...simpleInput({ name: before.name, categoryId: before.categoryId, salePrice: 95, sku: before.sku }),
      options: before.options,
      variants: before.variants.map((variant) => ({ ...variant, price: variant.key === before.variants[0]!.key ? 99 : null })),
    };
    const after = await products().update('p-003', input, before.images);
    expect(after.salePrice).toBe(95);
    expect(after.variants.map((variant) => variant.id)).toEqual(before.variants.map((variant) => variant.id));
    expect(after.stock).toBe(before.stock);
    expect(after.variants[0]!.price).toBe(99);
  });

  it('archives in bulk and hides archived products by default (PRO-R13)', async () => {
    await products().bulkUpdate(['p-006', 'p-007'], { isActive: false });
    expect((await products().list({ page: 1, limit: 50 })).total).toBe(12);
    expect((await products().list({ includeArchived: true, page: 1, limit: 50 })).total).toBe(14);
  });

  it('suggests the next SKU of the category', async () => {
    expect(await products().suggestSku('footwear')).toBe('CAL-013');
  });

  it('sets and removes branch prices', async () => {
    await products().setBranchPrices('branch-c1', [{ productId: 'p-001', variantId: null, price: 470 }]);
    expect((await products().list({ q: 'zapatillas urbanas', page: 1, limit: 5 })).items[0]?.salePrice).toBe(470);
    await products().setBranchPrices('branch-c1', [{ productId: 'p-001', variantId: null, price: null }]);
    expect(await products().branchPrices('p-001')).toEqual([]);
  });
});

describe('MockCategoriesRepository', () => {
  it('counts products, adds at the end and rejects repeated names (CAT-R2, CAT-R4)', async () => {
    const list = await categories().list(false);
    expect(list.map((category) => [category.name, category.productCount])).toEqual([
      ['Ropa', 6],
      ['Calzado', 3],
      ['Accesorios', 5],
    ]);
    const created = await categories().create('Deportivo');
    expect(created.sortOrder).toBe(4);
    await expect(categories().create('ROPA')).rejects.toMatchObject({ code: 'categoryNameTaken' });
  });

  it('reorders with the complete list only (CAT-R5)', async () => {
    await categories().reorder(['accessories', 'clothing', 'footwear']);
    expect((await categories().list(false)).map((category) => category.id)).toEqual(['accessories', 'clothing', 'footwear']);
    await expect(categories().reorder(['clothing'])).rejects.toMatchObject({ code: 'categoryNotFound' });
  });
});
