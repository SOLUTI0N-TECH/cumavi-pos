import { beforeEach, describe, expect, it } from 'vitest';

import { resetMockCatalog } from '@/panel/features/catalog/data/mock-catalog-repository';
import { countProgress, lineForCode } from '../domain/count';
import { suggestedQuantity } from '../domain/stock';
import { MockCountsRepository, resetMockCounts } from './mock-counts-repository';
import { MockInventoryRepository, resetMockInventory } from './mock-inventory-repository';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};
const counts = (branchId = 'branch-c1') => new MockCountsRepository(BUSINESS, branchId, 'Rosa Condori', noDelay);
const inventory = (branchId = 'branch-c1') => new MockInventoryRepository(BUSINESS, branchId, 'Rosa Condori', noDelay);

beforeEach(() => {
  resetMockCatalog(BUSINESS);
  resetMockInventory(BUSINESS);
  resetMockCounts(BUSINESS);
});

async function stockOf(variantId: string, branchId = 'branch-c1') {
  const { items } = await inventory(branchId).listStock({ variantIds: [variantId], page: 1, limit: 1 });
  return items[0]!.stock;
}

describe('MockCountsRepository (INV-R10 to INV-R13)', () => {
  it('seeds an applied count in Sopocachi and one in progress in Miraflores', async () => {
    expect((await counts().listCounts()).map((count) => [count.number, count.status])).toEqual([['CI-0001', 'applied']]);
    const [open] = await counts('branch-c2').listCounts();
    expect(open).toMatchObject({ number: 'CI-0002', status: 'in_progress' });
    expect(open!.counted).toBeGreaterThan(0);
    expect(open!.counted).toBeLessThan(open!.lines);
  });

  it('allows one count in progress per branch', async () => {
    await expect(counts('branch-c2').createCount({}, 'k1')).rejects.toMatchObject({ code: 'countInProgress' });
  });

  it('freezes the expected stock and adds the difference to the stock of today', async () => {
    const created = await counts().createCount({ note: 'Fin de mes' }, 'k1');
    expect(created).toMatchObject({ number: 'CI-0003', status: 'in_progress' });
    const first = created.lines.find((line) => line.expected > 0);
    const second = created.lines.find((line) => line !== first);
    const before = await stockOf(first!.variantId);
    expect(first!.expected).toBe(before);

    // A sale while counting: the system goes down by one after the count started.
    await inventory().recordMovements(
      { kind: 'adjustment', lines: [{ id: 'x', productId: first!.productId, variantId: first!.variantId, delta: -1, reason: 'loss' }] },
      'sold',
    );
    const saved = await counts().saveCount(created.id, [
      { lineId: first!.id, counted: first!.expected + 2 },
      { lineId: second!.id, counted: second!.expected },
    ]);
    expect(countProgress(saved.lines)).toMatchObject({ counted: 2, withDifference: 1, surplus: 2 });

    const applied = await counts().applyCount(created.id);
    expect(applied.status).toBe('applied');
    // INV-R12: +2 over the frozen stock, on top of today's (before − 1).
    expect(await stockOf(first!.variantId)).toBe(before - 1 + 2);
    const { items } = await inventory().listMovements({ variantId: first!.variantId, limit: 1 });
    expect(items[0]).toMatchObject({ type: 'adjustment', reason: 'count', delta: 2, sourceNumber: 'CI-0003' });
    await expect(counts().saveCount(created.id, [])).rejects.toMatchObject({ code: 'invalidCountTransition' });
  });

  it('needs something counted to apply', async () => {
    const created = await counts().createCount({}, 'k1');
    await expect(counts().applyCount(created.id)).rejects.toMatchObject({ code: 'nothingCounted' });
    expect((await counts().cancelCount(created.id)).status).toBe('cancelled');
  });

  it('finds a line by its scanned code', async () => {
    const created = await counts().createCount({}, 'k1');
    const withSku = created.lines.find((line) => line.sku)!;
    expect(lineForCode(created.lines, ` ${withSku.sku!.toLowerCase()} `)?.id).toBe(withSku.id);
    expect(lineForCode(created.lines, 'NO-EXISTE')).toBeNull();
  });
});

describe('minimum stock (B10)', () => {
  it('replaces the threshold of the stock level and feeds the reorder list', async () => {
    const { items } = await inventory().listStock({ page: 1, limit: 200 });
    const plenty = items.find((row) => row.stockLevel === 'ok' && row.minStock === null)!;
    expect(plenty.stockLevel).toBe('ok');
    const updated = await inventory().setMinStock(plenty, plenty.stock + 1);
    expect(updated).toMatchObject({ minStock: plenty.stock + 1, stockLevel: 'low' });
    const restock = await inventory().listStock({ needsRestock: true, page: 1, limit: 200 });
    expect(restock.items.map((row) => row.variantId)).toContain(plenty.variantId);
    expect(restock.items.every((row) => row.stockLevel !== 'ok')).toBe(true);
    await expect(inventory().setMinStock(plenty, -1)).rejects.toMatchObject({ code: 'invalidMinStock' });
    // The minimum is per branch.
    expect((await inventory('branch-c2').listStock({ variantIds: [plenty.variantId], page: 1, limit: 1 })).items[0]?.minStock).toBeNull();
  });

  it('suggests reaching twice the minimum', () => {
    expect(suggestedQuantity({ stock: 2, minStock: 5 }, 3)).toBe(8);
    expect(suggestedQuantity({ stock: 6, minStock: 5 }, 3)).toBe(0);
    expect(suggestedQuantity({ stock: -1, minStock: null }, 3)).toBe(6);
  });
});
