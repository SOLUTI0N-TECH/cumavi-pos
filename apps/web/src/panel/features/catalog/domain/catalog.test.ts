import { describe, expect, it } from 'vitest';

import { categoryNameProblem, isCategoryNameTaken, moveInOrder } from './category';
import { isValidBarcode, isValidSku, nextSku, normalizeCode, skuPrefix, variantSku } from './codes';
import { expandLabels, labelItems } from './labels';
import { combinations, marginOf, type Product, stockLevelOf, variantKey } from './product';
import {
  costAbovePrice,
  draftToInput,
  emptyDraft,
  fillVariantSkus,
  parseAmount,
  renameOptionValue,
  updateVariant,
  validateDraft,
  withOptions,
} from './product-draft';

const COLOR = { name: 'Color', values: ['Rojo', 'Azul'] };
const SIZE = { name: 'Talla', values: ['38', '40'] };

describe('codes (PRO-R7, PRO-R8)', () => {
  it('normalizes and validates SKUs and barcodes like the app', () => {
    expect(normalizeCode(' cal 001 ')).toBe('CAL001');
    expect(isValidSku('cal-001')).toBe(true);
    expect(isValidSku('a')).toBe(false);
    expect(isValidBarcode('7771234567890')).toBe(true);
    expect(isValidBarcode('77#1')).toBe(false);
    expect(isValidSku('')).toBe(true);
  });

  it('suggests the next SKU of a category and variant SKUs', () => {
    expect(skuPrefix('Calzado')).toBe('CAL');
    expect(skuPrefix('Artículos de baño')).toBe('ART');
    expect(skuPrefix('TV')).toBe('PRD');
    expect(nextSku('CAL', ['CAL-001', 'CAL-003-ROJ-38', 'ROP-009', null])).toBe('CAL-004');
    expect(variantSku('CAL-004', { Color: 'Rojo', Talla: '38' })).toBe('CAL-004-ROJ-38');
  });
});

describe('variants (PRO-R3, PRO-R4)', () => {
  it('builds every combination in option order with stable keys', () => {
    const all = combinations([COLOR, SIZE]);
    expect(all).toHaveLength(4);
    expect(all.map((values) => variantKey([COLOR, SIZE], values))).toEqual(['rojo/38', 'rojo/40', 'azul/38', 'azul/40']);
    expect(combinations([])).toEqual([]);
  });

  it('keeps the data of existing combinations when values change', () => {
    let draft = withOptions({ ...emptyDraft(), hasVariants: true }, [COLOR, SIZE]);
    draft = updateVariant(draft, 'rojo/38', { price: '470', sku: 'X-1' });
    draft = withOptions(draft, [COLOR, { name: 'Talla', values: ['38', '40', '42'] }]);
    expect(draft.variants).toHaveLength(6);
    expect(draft.variants.find((variant) => variant.key === 'rojo/38')).toMatchObject({ price: '470', sku: 'X-1' });
  });

  it('keeps the variant id when a value is renamed', () => {
    let draft = withOptions({ ...emptyDraft(), hasVariants: true }, [COLOR]);
    draft = updateVariant(draft, 'rojo', { id: 'variant-1' });
    draft = renameOptionValue(draft, 0, 'Rojo', 'Granate');
    expect(draft.options[0]!.values).toEqual(['Granate', 'Azul']);
    expect(draft.variants[0]).toMatchObject({ id: 'variant-1', key: 'granate', optionValues: { Color: 'Granate' } });
  });

  it('fills empty variant SKUs from the product SKU', () => {
    let draft = withOptions({ ...emptyDraft(), hasVariants: true }, [COLOR]);
    draft = updateVariant(draft, 'azul', { sku: 'OWN-1' });
    expect(fillVariantSkus(draft, 'cal-004').variants.map((variant) => variant.sku)).toEqual(['CAL-004-ROJ', 'OWN-1']);
  });
});

describe('validateDraft (PRO-R1, PRO-R2, PRO-R3, PRO-R7)', () => {
  const valid = { ...emptyDraft('cat-1'), name: 'Zapatillas', salePrice: '450' };

  it('accepts a simple product and reports the backend codes', () => {
    expect(validateDraft(valid)).toEqual({});
    expect(validateDraft({ ...valid, name: 'Za', categoryId: '', salePrice: '0', costPrice: '-1' })).toEqual({
      name: 'productNameTooShort',
      categoryId: 'categoryRequired',
      salePrice: 'invalidSalePrice',
      costPrice: 'negativeCostPrice',
    });
  });

  it('needs complete options and finds repeated codes', () => {
    expect(validateDraft({ ...valid, hasVariants: true, options: [{ name: 'Color', values: [] }] }).options).toBe(
      'incompleteVariantOptions',
    );
    let draft = withOptions({ ...valid, hasVariants: true, sku: 'CAL-1' }, [COLOR]);
    draft = updateVariant(draft, 'azul', { sku: 'cal-1' });
    expect(validateDraft(draft)).toEqual({ 'variants.azul.sku': 'productCodeRepeated' });
  });

  it('warns when the cost is above the price', () => {
    expect(costAbovePrice({ ...valid, costPrice: '500' })).toBe(true);
    expect(costAbovePrice({ ...valid, costPrice: '300' })).toBe(false);
  });
});

describe('draftToInput', () => {
  it('sends numbers, normalized codes, and cost only when allowed', () => {
    let draft = withOptions({ ...emptyDraft('cat-1'), name: 'Polera', salePrice: '89,50', costPrice: '40', hasVariants: true }, [SIZE]);
    draft = updateVariant(draft, '40', { price: '95', sku: ' rop 1 ' });
    draft = { ...draft, initialStock: { 'branch-c1': { '38': '3', '40': '' } } };

    const withCost = draftToInput(draft, { includeCost: true, creating: true });
    expect(withCost).toMatchObject({ salePrice: 89.5, costPrice: 40, barcode: null });
    expect(withCost.variants[1]).toMatchObject({ key: '40', price: 95, sku: 'ROP1', costPrice: null });
    expect(withCost.initialStock).toEqual([{ branchId: 'branch-c1', variantKey: '38', quantity: 3 }]);

    const withoutCost = draftToInput(draft, { includeCost: false, creating: false });
    expect(withoutCost.costPrice).toBeUndefined();
    expect('costPrice' in withoutCost.variants[0]!).toBe(false);
    expect(withoutCost.initialStock).toBeUndefined();
  });

  it('parses amounts with comma or dot', () => {
    expect(parseAmount('12,5')).toBe(12.5);
    expect(parseAmount('1229.90')).toBe(1229.9);
    expect(parseAmount('')).toBeNaN();
  });
});

describe('categories (CAT-R1, CAT-R2)', () => {
  const categories = [{ id: 'c1', name: 'Calzado', sortOrder: 1, isArchived: true, productCount: 0 }];

  it('validates length and uniqueness ignoring case and accents', () => {
    expect(categoryNameProblem(' A ')).toBe('categoryNameInvalid');
    expect(categoryNameProblem('Ropa')).toBeNull();
    expect(isCategoryNameTaken(categories, 'CALZADÓ')).toBe(true);
    expect(isCategoryNameTaken(categories, 'Calzado', 'c1')).toBe(false);
  });

  it('moves an id inside the order', () => {
    expect(moveInOrder(['a', 'b', 'c'], 'c', 0)).toEqual(['c', 'a', 'b']);
    expect(moveInOrder(['a', 'b'], 'a', 5)).toEqual(['a', 'b']);
  });
});

describe('stock and margin', () => {
  it('uses the business threshold', () => {
    expect([stockLevelOf(0, 5), stockLevelOf(5, 5), stockLevelOf(6, 5)]).toEqual(['out', 'low', 'ok']);
    expect(marginOf(450, 290)).toBeCloseTo(0.3556, 3);
    expect(marginOf(0, 10)).toBeNull();
  });
});

describe('labels', () => {
  const base: Product = {
    id: 'p-1',
    name: 'Zapatilla',
    slug: 'zapatilla',
    categoryId: 'footwear',
    description: '',
    salePrice: 100,
    hasVariants: true,
    isActive: true,
    showOnline: true,
    sku: 'CAL-001',
    barcode: null,
    images: [],
    options: [{ name: 'Talla', values: ['38', '39', '40'] }],
    variants: [
      { id: 'v1', key: '38', optionValues: { Talla: '38' }, price: 120, stock: 2, imageId: null, sku: 'CAL-001-38', barcode: '7770000000011', isActive: true },
      { id: 'v2', key: '39', optionValues: { Talla: '39' }, price: null, stock: 0, imageId: null, sku: null, barcode: null, isActive: true },
      { id: 'v3', key: '40', optionValues: { Talla: '40' }, price: null, stock: 5, imageId: null, sku: 'CAL-001-40', barcode: null, isActive: false },
    ],
    stock: 2,
    stockLevel: 'low',
    createdAt: '2026-01-01T00:00:00Z',
  };

  it('makes one label per active variant, barcode before SKU, own price first', () => {
    const items = labelItems(base);
    expect(items.map((item) => [item.variant, item.code, item.price])).toEqual([
      ['38', '7770000000011', 120],
      ['39', null, 100],
    ]);
  });

  it('expands quantities and skips items without a code', () => {
    const items = labelItems(base);
    expect(expandLabels(items, { 'p-1:v1': 3, 'p-1:v2': 2 })).toHaveLength(3);
  });
});
