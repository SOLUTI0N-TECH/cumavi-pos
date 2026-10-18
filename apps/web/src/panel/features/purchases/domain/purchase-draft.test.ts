import { describe, expect, it } from 'vitest';

import type { StockRow } from '@/panel/features/inventory/domain/stock';
import {
  addPurchaseLine,
  draftToInput,
  draftTotals,
  emptyDraft,
  linesFromRows,
  parseRequestedLines,
  receiptProblems,
  validateDraft,
} from './purchase-draft';

const row = (fields: Partial<StockRow> = {}): StockRow => ({
  productId: 'p1',
  productName: 'Chompa de lana',
  variantId: 'v1',
  variantLabel: 'M',
  categoryId: 'c1',
  sku: 'ROP-004-M',
  barcode: null,
  imageUrl: null,
  unitCost: 95,
  stock: 2,
  minStock: null,
  stockLevel: 'low',
  ...fields,
});

let ids = 0;
const newId = () => `line-${(ids += 1)}`;

describe('purchase order draft', () => {
  it('adds a variant with its last cost and adds a unit when picked again', () => {
    const once = addPurchaseLine([], row(), newId);
    expect(once[0]).toMatchObject({ quantity: '1', unitCost: '95', stock: 2 });
    const twice = addPurchaseLine(once, row(), newId);
    expect(twice).toHaveLength(1);
    expect(twice[0]!.quantity).toBe('2');
  });

  it('flags each field with the backend code', () => {
    const draft = emptyDraft('branch-c1');
    expect(validateDraft(draft)).toMatchObject({ supplierId: 'supplierRequired', lines: 'emptyPurchaseOrder' });
    const [line] = addPurchaseLine([], row({ unitCost: null }), newId);
    const errors = validateDraft({
      ...draft,
      supplierId: 's1',
      lines: [{ ...line!, quantity: '0', discount: '-1' }],
      discount: '999',
      expectedDate: '2026-10-20',
      dueDate: '2026-10-18',
    });
    expect(errors).toMatchObject({
      [`${line!.id}.quantity`]: 'invalidStockQuantity',
      [`${line!.id}.unitCost`]: 'negativeCostPrice',
      [`${line!.id}.discount`]: 'invalidDiscount',
      discount: 'invalidDiscount',
      dueDate: 'dueBeforeExpected',
    });
  });

  it('turns the typed text into the API input, with commas as decimals', () => {
    const [line] = addPurchaseLine([], row(), newId);
    const draft = {
      ...emptyDraft('branch-c1', 's1'),
      discount: '10',
      tax: '',
      note: '  Urgente ',
      lines: [{ ...line!, quantity: '12', unitCost: '95,50', discount: '6' }],
    };
    expect(validateDraft(draft)).toEqual({});
    expect(draftTotals(draft)).toMatchObject({ subtotal: 1140, total: 1130, units: 12 });
    expect(draftToInput(draft)).toMatchObject({
      supplierId: 's1',
      note: 'Urgente',
      discount: 10,
      tax: 0,
      expectedDate: null,
      lines: [{ quantity: 12, unitCost: 95.5, discount: 6 }],
    });
  });

  it('checks receipt quantities against what is pending (COM-R3)', () => {
    const pending = [
      { id: 'a', pending: 4 },
      { id: 'b', pending: 2 },
    ];
    expect(receiptProblems(pending, { a: '4', b: '' })).toEqual({ errors: new Set(), units: 4, empty: false });
    expect(receiptProblems(pending, { a: '5', b: 'x' }).errors).toEqual(new Set(['a', 'b']));
    expect(receiptProblems(pending, { a: '0' }).empty).toBe(true);
  });

  it('prefills lines from the reorder list link, skipping what is not valid', () => {
    const requested = parseRequestedLines('v1:6,v2:0,v3:x,:4,v9:3');
    expect([...requested]).toEqual([
      ['v1', 6],
      ['v9', 3],
    ]);
    const lines = linesFromRows([row(), row({ variantId: 'v9', productName: 'Gorra' })], requested, newId);
    expect(lines.map((line) => [line.variantId, line.quantity, line.unitCost])).toEqual([
      ['v1', '6', '95'],
      ['v9', '3', '95'],
    ]);
  });
});
