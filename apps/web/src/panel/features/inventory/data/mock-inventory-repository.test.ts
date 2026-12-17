import { beforeEach, describe, expect, it } from 'vitest';

import { MockProductsRepository, resetMockCatalog } from '@/panel/features/catalog/data/mock-catalog-repository';
import { defaultVariantId, MockInventoryRepository, resetMockInventory } from './mock-inventory-repository';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};
const inventory = (branchId = 'branch-c1') => new MockInventoryRepository(BUSINESS, branchId, 'Rosa Condori', noDelay);
const products = (branchId = 'branch-c1') => new MockProductsRepository(BUSINESS, branchId, noDelay);
// Billetera de cuero: a simple product with 1 unit in C1.
const WALLET = defaultVariantId('p-014');
const WALLET_PRODUCT = 'p-014';

beforeEach(() => {
  resetMockCatalog(BUSINESS);
  resetMockInventory(BUSINESS);
});

describe('MockInventoryRepository', () => {
  it('lists one row per variant with the stock of every branch', async () => {
    const page = await inventory().listStock({ q: 'billetera', allBranches: true, page: 1, limit: 20 });
    expect(page.items).toHaveLength(1);
    expect(page.items[0]).toMatchObject({ variantId: WALLET, stock: 1, stockLevel: 'low' });
    expect(Object.keys(page.items[0]!.stockByBranch ?? {})).toContain('branch-c2');
  });

  it('seeds a history whose last stockAfter is the stock of today', async () => {
    for (const branchId of ['branch-c1', 'branch-c2']) {
      const stock = (await inventory(branchId).listStock({ page: 1, limit: 200 })).items;
      const { items } = await inventory(branchId).listMovements({ limit: 500 });
      const latest = new Map<string, number>();
      for (const movement of [...items].reverse()) latest.set(movement.variantId, movement.stockAfter);
      for (const row of stock) expect(latest.get(row.variantId) ?? 0).toBe(row.stock);
    }
  });

  it('applies a receipt, updates the catalog stock and replays the same key (INV-R2, idempotency)', async () => {
    const batch = { kind: 'receipt' as const, lines: [{ id: 'l1', productId: WALLET_PRODUCT, variantId: WALLET, delta: 5, unitCost: 50 }] };
    const [movement] = await inventory().recordMovements(batch, 'key-1');
    expect(movement).toMatchObject({ type: 'purchase', delta: 5, stockAfter: 6, userName: 'Rosa Condori' });
    await inventory().recordMovements(batch, 'key-1');
    const wallet = await products().get('p-014');
    expect(wallet.stock).toBe(6);
    expect(wallet.costPrice).toBe(50);
  });

  it('applies all lines or none (INV-R1, INV-R3)', async () => {
    const promise = inventory().recordMovements(
      {
        kind: 'adjustment',
        lines: [
          { id: 'a', productId: WALLET_PRODUCT, variantId: WALLET, delta: 2, reason: 'other' },
          { id: 'b', productId: WALLET_PRODUCT, variantId: WALLET, delta: -10, reason: 'loss' },
        ],
      },
      'key-2',
    );
    await expect(promise).rejects.toMatchObject({ code: 'insufficientStock' });
    expect((await products().get('p-014')).stock).toBe(1);
    await expect(
      inventory().recordMovements(
        { kind: 'adjustment', lines: [{ id: 'c', productId: WALLET_PRODUCT, variantId: WALLET, countedQuantity: 1, reason: 'count' }] },
        'key-3',
      ),
    ).rejects.toMatchObject({ code: 'noStockChange' });
  });

  it('moves stock with a transfer and keeps the shortage (INV-R7, INV-R8)', async () => {
    await inventory().recordMovements({ kind: 'receipt', lines: [{ id: 'r', productId: WALLET_PRODUCT, variantId: WALLET, delta: 9 }] }, 'key-4');
    const c2Before = (await products('branch-c2').get('p-014')).stock;
    const draft = await inventory().createTransfer(
      { toBranchId: 'branch-c2', lines: [{ productId: WALLET_PRODUCT, variantId: WALLET, quantity: 10 }] },
      'key-5',
    );
    await expect(inventory().receiveTransfer(draft.id, [])).rejects.toMatchObject({ code: 'invalidTransferTransition' });
    await inventory().sendTransfer(draft.id);
    await expect(inventory().cancelTransfer(draft.id)).rejects.toMatchObject({ code: 'invalidTransferTransition' });
    await expect(inventory().receiveTransfer(draft.id, [])).rejects.toMatchObject({ code: 'branchForbidden' });
    const received = await inventory('branch-c2').receiveTransfer(draft.id, [
      { variantId: WALLET, quantityReceived: 9 },
    ]);
    expect(received.status).toBe('received');
    expect(received.lines[0]).toMatchObject({ quantitySent: 10, quantityReceived: 9 });
    expect((await products().get('p-014')).stock).toBe(0);
    expect((await products('branch-c2').get('p-014')).stock).toBe(c2Before + 9);
  });

  it('rejects a transfer to the same branch', async () => {
    await expect(
      inventory().createTransfer({ toBranchId: 'branch-c1', lines: [{ productId: WALLET_PRODUCT, variantId: WALLET, quantity: 1 }] }, 'key-6'),
    ).rejects.toMatchObject({ code: 'transferSameBranch' });
  });
});
