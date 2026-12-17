import type { ApiClient } from '@cumavi-pos/api-client';
import { describe, expect, it, vi } from 'vitest';

import { type ApiCountMovement, BrowserCountsRepository, countsFromMovements } from './browser-counts-repository';

const product = {
  id: 'p1',
  name: 'Billetera',
  categoryId: 'cat-1',
  salePrice: 95,
  basePrice: 95,
  costPrice: 57,
  hasVariants: false,
  isActive: true,
  stock: 3,
  stockLevel: 'healthy',
  sku: 'ACC-005',
  barcode: null,
  images: [],
  options: [],
  variants: [],
};

function memoryStorage() {
  const items = new Map<string, string>();
  return { getItem: (key: string) => items.get(key) ?? null, setItem: (key: string, value: string) => void items.set(key, value) };
}

function fakeApi(movements: ApiCountMovement[] = []) {
  const post = vi.fn(async (_path: string, body: { lines: unknown[] }) =>
    body.lines.map(() => ({ ...movement, batchId: 'batch-new' })),
  );
  const get = vi.fn(async (path: string) => {
    if (path === '/products') return { items: [product], total: 1 };
    if (path === '/stock-movements') return { items: movements, nextCursor: null };
    return [];
  });
  return { api: { get, post } as unknown as ApiClient, get, post };
}

const movement: ApiCountMovement = {
  productId: 'p1',
  productName: 'Billetera',
  variantId: null,
  variantLabel: null,
  delta: -1,
  stockAfter: 2,
  reason: 'count',
  note: 'CI-0004 · Calzado',
  unitCost: 57,
  batchId: 'b-other',
  userName: 'Rosa',
  createdAt: '2026-12-16T15:00:00Z',
};

describe('counts kept in the browser', () => {
  it('freezes the stock, applies the differences as count adjustments and keeps one in progress per branch', async () => {
    const { api, post } = fakeApi();
    let next = 0;
    const repo = new BrowserCountsRepository(api, 'biz', 'b1', 'Carla', memoryStorage(), () => `id-${(next += 1)}`);

    const count = await repo.createCount({}, 'key-1');
    expect(count).toMatchObject({ number: 'CI-0001', status: 'in_progress' });
    expect(count.lines).toEqual([expect.objectContaining({ variantId: 'p1', expected: 3, counted: null, sku: 'ACC-005' })]);
    expect(await repo.createCount({}, 'key-1')).toMatchObject({ id: count.id });
    await expect(repo.createCount({}, 'key-2')).rejects.toMatchObject({ code: 'countInProgress' });

    await repo.saveCount(count.id, [{ lineId: count.lines[0]!.id, counted: 1 }]);
    const applied = await repo.applyCount(count.id);
    expect(applied.status).toBe('applied');
    const [path, body] = post.mock.calls[0]!;
    expect(path).toBe('/stock-movements');
    expect(body).toMatchObject({ kind: 'adjustment', lines: [{ productId: 'p1', delta: -2, reason: 'count', note: 'CI-0001' }] });
    expect(body.lines[0]).not.toHaveProperty('variantId');
  });

  it('adds the counts applied from another browser, numbered after them', async () => {
    const { api } = fakeApi([movement, { ...movement, reason: 'damage', batchId: 'b-damage' }]);
    const repo = new BrowserCountsRepository(api, 'biz', 'b1', 'Carla', memoryStorage());
    const list = await repo.listCounts();
    expect(list).toEqual([expect.objectContaining({ number: 'CI-0004', categoryName: 'Calzado', status: 'applied', withDifference: 1 })]);
    expect((await repo.createCount({}, 'key-1')).number).toBe('CI-0005');
  });

  it('rebuilds a count from its adjustments: expected before, counted after', () => {
    const [count] = countsFromMovements([movement, { ...movement, note: 'faltaba' }], 'b1');
    expect(count!.lines[0]).toMatchObject({ expected: 3, counted: 2, variantId: 'p1' });
    expect(countsFromMovements([{ ...movement, note: 'CI-0007' }], 'b1')[0]).toMatchObject({ number: 'CI-0007', categoryName: null });
    expect(countsFromMovements([{ ...movement, note: 'faltaba' }], 'b1')).toEqual([]);
  });
});
