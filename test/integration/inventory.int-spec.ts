import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api, RequestOptions } from '../setup/api';
import { Fixtures, OwnerWithBusiness } from '../setup/fixtures';
import { createTestApp } from '../setup/test-app';

describe('Inventory (B3)', () => {
  let app: NestFastifyApplication;
  let api: Api;
  let db: DataSource;
  let fixtures: Fixtures;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
    db = app.get(DataSource);
    fixtures = new Fixtures(api, db);
  });

  afterAll(async () => {
    await app.close();
  });

  const as = (
    owner: OwnerWithBusiness,
    branchId = owner.mainBranchId,
    token = owner.token,
  ): RequestOptions => ({ token, businessId: owner.businessId, branchId });

  async function simpleProduct(owner: OwnerWithBusiness, stock = 0) {
    const categories = await api.get('/v1/categories', as(owner));
    const res = await api.post(
      '/v1/products',
      {
        name: `Producto ${randomUUID().slice(0, 6)}`,
        categoryId: categories.body.data[0].id,
        salePrice: 100,
        costPrice: 40,
        stock,
      },
      as(owner),
    );
    if (res.status !== 201) throw new Error(JSON.stringify(res.body));
    return res.body.data as { id: string; stock: number };
  }

  async function shoe(owner: OwnerWithBusiness) {
    const categories = await api.get('/v1/categories', as(owner));
    const res = await api.post(
      '/v1/products',
      {
        name: 'Zapatillas',
        categoryId: categories.body.data[0].id,
        salePrice: 450,
        options: [{ name: 'Talla', values: ['38', '40'] }],
        variants: [
          { optionValues: { Talla: '38' }, stock: 5 },
          { optionValues: { Talla: '40' }, stock: 2 },
        ],
      },
      as(owner),
    );
    return res.body.data as {
      id: string;
      variants: Array<{ id: string; key: string }>;
    };
  }

  const stockOf = async (
    owner: OwnerWithBusiness,
    productId: string,
    branchId = owner.mainBranchId,
  ) =>
    (await api.get(`/v1/products/${productId}`, as(owner, branchId))).body.data;

  const movements = (
    owner: OwnerWithBusiness,
    body: Record<string, unknown>,
    options: Partial<RequestOptions> = {},
  ) =>
    api.post(
      '/v1/stock-movements',
      { id: randomUUID(), ...body },
      { ...as(owner), ...options },
    );

  describe('receipts and adjustments', () => {
    it('receives goods and updates the cost (INV-R6)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const product = await simpleProduct(owner);

      const res = await movements(owner, {
        kind: 'receipt',
        supplierName: 'Distribuidora Andina',
        note: 'Factura 123',
        lines: [{ productId: product.id, quantity: 10, unitCost: 50 }],
      });
      expect(res.status).toBe(201);
      expect(res.body.data).toEqual([
        expect.objectContaining({
          productId: product.id,
          variantId: null,
          delta: 10,
          stockAfter: 10,
          type: 'purchase',
          unitCost: 50,
          userName: 'Usuario Prueba',
        }),
      ]);
      const after = await stockOf(owner, product.id);
      expect(after).toMatchObject({ stock: 10, costPrice: 50 });
    });

    it('validates lines with the F3 codes', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const product = await simpleProduct(owner, 5);
      const cases: Array<[Record<string, unknown>, string]> = [
        [{ kind: 'receipt', lines: [] }, 'emptyGoodsReceipt'],
        [
          { kind: 'receipt', lines: [{ productId: product.id, quantity: 0 }] },
          'invalidStockQuantity',
        ],
        [
          { kind: 'adjustment', lines: [{ productId: product.id, delta: -1 }] },
          'adjustmentReasonRequired',
        ],
        [
          {
            kind: 'adjustment',
            lines: [{ productId: product.id, delta: 0, reason: 'loss' }],
          },
          'noStockChange',
        ],
        [
          {
            kind: 'adjustment',
            lines: [
              { productId: product.id, countedQuantity: 5, reason: 'count' },
            ],
          },
          'noStockChange',
        ],
      ];
      for (const [body, code] of cases) {
        const res = await movements(owner, body);
        expect({ body, code: res.body.code }).toEqual({ body, code });
      }
    });

    it('applies a batch completely or not at all (INV-R1, INV-R3)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const a = await simpleProduct(owner, 5);
      const b = await simpleProduct(owner, 1);
      const batchId = randomUUID();

      const res = await api.post(
        '/v1/stock-movements',
        {
          id: batchId,
          kind: 'adjustment',
          lines: [
            { productId: a.id, delta: -2, reason: 'damage' },
            { productId: b.id, delta: -3, reason: 'loss' },
          ],
        },
        as(owner),
      );
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('insufficientStock');
      expect(res.body.details.lines[0]).toMatchObject({
        available: 1,
        requested: 3,
      });

      expect((await stockOf(owner, a.id)).stock).toBe(5);
      const batches = await db.query(
        `SELECT id FROM stock_batches WHERE id = $1`,
        [batchId],
      );
      expect(batches).toEqual([]);
    });

    it('computes count adjustments on the server', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const product = await simpleProduct(owner, 10);
      const res = await movements(owner, {
        kind: 'adjustment',
        lines: [{ productId: product.id, countedQuantity: 7, reason: 'count' }],
      });
      expect(res.body.data[0]).toMatchObject({
        delta: -3,
        stockAfter: 7,
        type: 'adjustment',
        reason: 'count',
      });
    });

    it('never goes below zero under concurrency', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const product = await simpleProduct(owner, 10);

      const results = await Promise.all(
        Array.from({ length: 50 }, () =>
          movements(owner, {
            kind: 'adjustment',
            lines: [{ productId: product.id, delta: -1, reason: 'loss' }],
          }),
        ),
      );
      const ok = results.filter((r) => r.status === 201);
      const rejected = results.filter((r) => r.status === 409);
      expect(ok).toHaveLength(10);
      expect(rejected).toHaveLength(40);
      expect(rejected.every((r) => r.body.code === 'insufficientStock')).toBe(
        true,
      );

      expect((await stockOf(owner, product.id)).stock).toBe(0);
      const after: Array<{ stock_after: number }> = await db.query(
        `SELECT stock_after FROM stock_movements
         WHERE product_id = $1 AND type = 'adjustment' ORDER BY stock_after`,
        [product.id],
      );
      expect(after.map((m) => m.stock_after)).toEqual([
        0, 1, 2, 3, 4, 5, 6, 7, 8, 9,
      ]);
    });

    it('does not duplicate a retried batch', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const product = await simpleProduct(owner);
      const body = {
        id: randomUUID(),
        kind: 'receipt',
        lines: [{ productId: product.id, quantity: 4 }],
      };
      const first = await api.post('/v1/stock-movements', body, as(owner));
      const second = await api.post('/v1/stock-movements', body, as(owner));
      expect(second.body.data[0].id).toBe(first.body.data[0].id);
      expect((await stockOf(owner, product.id)).stock).toBe(4);
    });

    it('needs stock.receive or stock.adjust', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const product = await simpleProduct(owner, 3);
      const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
        owner.mainBranchId,
      ]);
      const res = await movements(
        owner,
        { kind: 'receipt', lines: [{ productId: product.id, quantity: 1 }] },
        { token: cashier },
      );
      expect(res.status).toBe(403);
    });
  });

  describe('history', () => {
    it('filters and pages with a cursor', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const product = await simpleProduct(owner, 1);
      for (const quantity of [1, 2, 3]) {
        await movements(owner, {
          kind: 'receipt',
          lines: [{ productId: product.id, quantity }],
        });
      }

      const all = await api.get(
        `/v1/stock-movements?productId=${product.id}`,
        as(owner),
      );
      expect(all.body.data.items.map((m: { type: string }) => m.type)).toEqual([
        'purchase',
        'purchase',
        'purchase',
        'initial',
      ]);

      const page1 = await api.get(
        `/v1/stock-movements?productId=${product.id}&types=purchase&limit=2`,
        as(owner),
      );
      expect(
        page1.body.data.items.map((m: { delta: number }) => m.delta),
      ).toEqual([3, 2]);
      const page2 = await api.get(
        `/v1/stock-movements?productId=${product.id}&types=purchase&limit=2&cursor=${page1.body.data.nextCursor}`,
        as(owner),
      );
      expect(
        page2.body.data.items.map((m: { delta: number }) => m.delta),
      ).toEqual([1]);
      expect(page2.body.data.nextCursor).toBeNull();
    });
  });

  describe('transfers', () => {
    it('sends from origin and receives at destination (INV-R7)', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const branchB = await fixtures.addBranch(owner);
      const product = await shoe(owner);
      const [t38, t40] = product.variants;

      const same = await api.post(
        '/v1/stock-transfers',
        { id: randomUUID(), toBranchId: owner.mainBranchId, lines: [] },
        as(owner),
      );
      expect(same.body.code).toBe('transferSameBranch');

      const created = await api.post(
        '/v1/stock-transfers',
        {
          id: randomUUID(),
          toBranchId: branchB,
          note: 'Reposición',
          lines: [
            { productId: product.id, variantId: t38.id, quantity: 3 },
            { productId: product.id, variantId: t40.id, quantity: 2 },
          ],
        },
        as(owner),
      );
      expect(created.status).toBe(201);
      const transfer = created.body.data;
      expect(transfer).toMatchObject({
        status: 'draft',
        displayNumber: 'TR-0001',
      });

      const fromB = await api.post(
        `/v1/stock-transfers/${transfer.id}/send`,
        undefined,
        as(owner, branchB),
      );
      expect(fromB.status).toBe(403);

      const sent = await api.post(
        `/v1/stock-transfers/${transfer.id}/send`,
        undefined,
        as(owner),
      );
      expect(sent.body.data.status).toBe('sent');
      expect((await stockOf(owner, product.id)).stock).toBe(2);

      const cancelSent = await api.post(
        `/v1/stock-transfers/${transfer.id}/cancel`,
        undefined,
        as(owner),
      );
      expect(cancelSent.status).toBe(409);
      expect(cancelSent.body.code).toBe('invalidTransferTransition');

      const receiveAtOrigin = await api.post(
        `/v1/stock-transfers/${transfer.id}/receive`,
        {},
        as(owner),
      );
      expect(receiveAtOrigin.status).toBe(403);

      const incoming = await api.get(
        '/v1/stock-transfers?direction=in',
        as(owner, branchB),
      );
      expect(incoming.body.data.map((t: { id: string }) => t.id)).toEqual([
        transfer.id,
      ]);

      const received = await api.post(
        `/v1/stock-transfers/${transfer.id}/receive`,
        { lines: [{ variantId: t40.id, quantityReceived: 1 }] },
        as(owner, branchB),
      );
      expect(received.body.data.status).toBe('received');
      const line40 = received.body.data.lines.find(
        (l: { variantId: string }) => l.variantId === t40.id,
      );
      expect(line40).toMatchObject({
        quantitySent: 2,
        quantityReceived: 1,
        shortage: 1,
      });
      expect((await stockOf(owner, product.id, branchB)).stock).toBe(4);

      const byBranch = await api.get(
        `/v1/stock?variantIds=${t40.id}`,
        as(owner),
      );
      expect(
        byBranch.body.data[0].branches.map((b: { stock: number }) => b.stock),
      ).toEqual([0, 1]);
    });

    it('keeps the draft when the origin lacks stock', async () => {
      const owner = await fixtures.ownerWithBusiness();
      const branchB = await fixtures.addBranch(owner);
      const product = await simpleProduct(owner, 1);
      const created = await api.post(
        '/v1/stock-transfers',
        {
          id: randomUUID(),
          toBranchId: branchB,
          lines: [{ productId: product.id, quantity: 5 }],
        },
        as(owner),
      );
      const send = await api.post(
        `/v1/stock-transfers/${created.body.data.id}/send`,
        undefined,
        as(owner),
      );
      expect(send.body.code).toBe('insufficientStock');
      const after = await api.get(
        `/v1/stock-transfers/${created.body.data.id}`,
        as(owner),
      );
      expect(after.body.data.status).toBe('draft');

      const cancelled = await api.post(
        `/v1/stock-transfers/${created.body.data.id}/cancel`,
        undefined,
        as(owner),
      );
      expect(cancelled.body.data.status).toBe('cancelled');
    });
  });
});
