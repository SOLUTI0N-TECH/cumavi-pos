import { describe, expect, it } from 'vitest';

import { shortageOf, type StockRow, transferUnits } from './stock';
import { addLine, type LineDraft, linesToBatch, receiptCost, resultingStock, updateLine, validateLines } from './stock-lines';

const row = (overrides: Partial<StockRow> = {}): StockRow => ({
  productId: 'p-1',
  productName: 'Polera',
  variantId: 'v-1',
  variantLabel: 'Negro · M',
  categoryId: 'clothing',
  sku: 'ROP-001-NEG-M',
  barcode: null,
  imageUrl: null,
  unitCost: 40,
  stock: 3,
  minStock: null,
  stockLevel: 'low',
  ...overrides,
});

let ids = 0;
const newId = () => `line-${(ids += 1)}`;
const firstLine = () => addLine([], row(), newId)[0] as LineDraft;

describe('stock lines', () => {
  it('adds one more unit when the same variant is scanned again', () => {
    const once = addLine([], row(), newId);
    const twice = addLine(once, row(), newId);
    expect(twice).toHaveLength(1);
    expect(twice[0]!.quantity).toBe('2');
    expect(twice[0]!.unitCost).toBe('40');
  });

  it('validates quantities, reasons and stock with the backend codes (INV-R1, INV-R4, INV-R5)', () => {
    const line = firstLine();
    expect(validateLines('receipt', [])).toEqual({ lines: 'emptyGoodsReceipt' });
    expect(validateLines('receipt', [{ ...line, quantity: '1,5' }])).toEqual({
      [`${line.id}.quantity`]: 'invalidStockQuantity',
    });
    expect(validateLines('adjustment', [{ ...line, mode: 'remove', quantity: '4', reason: 'loss' }])).toEqual({
      [`${line.id}.quantity`]: 'insufficientStock',
    });
    expect(validateLines('adjustment', [{ ...line, mode: 'add', quantity: '1' }])).toEqual({
      [`${line.id}.reason`]: 'adjustmentReasonRequired',
    });
    expect(validateLines('adjustment', [{ ...line, mode: 'count', quantity: '3' }])).toEqual({
      [`${line.id}.quantity`]: 'noStockChange',
    });
    expect(validateLines('adjustment', [{ ...line, mode: 'count', quantity: '0' }])).toEqual({});
    expect(validateLines('transfer', [{ ...line, quantity: '5' }])).toEqual({
      [`${line.id}.quantity`]: 'insufficientStock',
    });
  });

  it('builds the batch: receipts with cost, removals negative, counts with the count reason', () => {
    const line = firstLine();
    expect(
      linesToBatch('receipt', [{ ...line, quantity: '5', unitCost: '42,5' }], ' Factura 12 ', { includeCost: true }),
    ).toEqual({
      kind: 'receipt',
      note: 'Factura 12',
      lines: [{ id: line.id, productId: 'p-1', variantId: 'v-1', delta: 5, unitCost: 42.5 }],
    });
    expect(linesToBatch('receipt', [{ ...line, quantity: '5' }], '', { includeCost: false }).lines[0]).not.toHaveProperty(
      'unitCost',
    );
    const lines = updateLine([line], line.id, { mode: 'remove', quantity: '2', reason: 'damage' });
    expect(linesToBatch('adjustment', lines, '', { includeCost: false }).lines[0]).toMatchObject({
      delta: -2,
      reason: 'damage',
    });
    expect(
      linesToBatch('adjustment', [{ ...line, mode: 'count', quantity: '7' }], '', { includeCost: false }).lines[0],
    ).toMatchObject({ countedQuantity: 7, reason: 'count' });
  });

  it('shows the stock each line leaves and the receipt cost', () => {
    const line = firstLine();
    expect(resultingStock('receipt', { ...line, quantity: '4' })).toBe(7);
    expect(resultingStock('adjustment', { ...line, mode: 'count', quantity: '9' })).toBe(9);
    expect(resultingStock('transfer', { ...line, quantity: 'x' })).toBeNull();
    expect(receiptCost([{ ...line, quantity: '3', unitCost: '10' }, { ...line, quantity: '2', unitCost: '' }])).toBe(30);
  });
});

describe('transfers', () => {
  it('keeps the shortage on the line (INV-R7)', () => {
    const line = {
      variantId: 'v-1',
      productId: 'p-1',
      productName: 'Polera',
      variantLabel: '',
      sku: null,
      quantitySent: 10,
      quantityReceived: 9,
    };
    expect(shortageOf(line)).toBe(1);
    expect(shortageOf({ ...line, quantityReceived: null })).toBe(0);
    expect(
      transferUnits({
        id: 't',
        number: 'TR-0001',
        status: 'received',
        fromBranchId: 'a',
        toBranchId: 'b',
        note: null,
        lines: [line, { ...line, quantitySent: 2, quantityReceived: 2 }],
        createdBy: '',
        createdAt: '',
        sentAt: null,
        receivedAt: null,
        receivedBy: null,
      }),
    ).toEqual({ sent: 12, received: 11, shortage: 1 });
  });
});
