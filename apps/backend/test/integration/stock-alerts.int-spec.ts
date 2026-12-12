import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures, OwnerWithBusiness } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

interface Notification {
  type: string;
  title: string;
  body: string;
  data: Record<string, string>;
}

const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

describe('Stock minimums, alerts and reorder (B10, INV-R10)', () => {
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

  const setMin = (
    pos: Pos,
    items: Array<{
      productId: string;
      variantId?: string;
      minStock: number | null;
    }>,
    token?: string,
  ) => api.patch('/v1/stock/min', { items }, pos.as(undefined, token));

  /** Avisos `stock.low` del usuario; espera a que lleguen `expected`. */
  async function lowAlerts(
    pos: Pos,
    token: string,
    expected: number,
  ): Promise<Notification[]> {
    let items: Notification[] = [];
    // El aviso sale después del commit, en segundo plano.
    for (let i = 0; i < 20; i++) {
      await sleep(50);
      items = (
        (await api.get('/v1/notifications', pos.as(undefined, token))).body.data
          .items as Notification[]
      ).filter((n) => n.type === 'stock.low');
      if (items.length >= expected) break;
    }
    // Un aviso de más llegaría en este margen.
    await sleep(150);
    return (
      (await api.get('/v1/notifications', pos.as(undefined, token))).body.data
        .items as Notification[]
    ).filter((n) => n.type === 'stock.low');
  }

  const productOf = async (pos: Pos, id: string) =>
    (await api.get(`/v1/products/${id}`, pos.as())).body.data as {
      stock: number;
      minStock: number | null;
      stockLevel: string;
    };

  it('sets minimums by permission; null falls back to the threshold', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const product = await pos.product(100, 10);

    const denied = await setMin(
      pos,
      [{ productId: product.id, minStock: 5 }],
      cashier,
    );
    expect(denied.status).toBe(403);

    const saved = await setMin(pos, [{ productId: product.id, minStock: 12 }]);
    expect(saved.status).toBe(200);
    expect(saved.body.data).toEqual([
      expect.objectContaining({
        productId: product.id,
        quantity: 10,
        minStock: 12,
      }),
    ]);
    // 10 está sobre el umbral del negocio (5) pero bajo su propio mínimo.
    expect(await productOf(pos, product.id)).toMatchObject({
      minStock: 12,
      stockLevel: 'low',
    });
    const lowStock = await api.get('/v1/products/low-stock', pos.as());
    expect(lowStock.body.data.items.map((p: { id: string }) => p.id)).toContain(
      product.id,
    );

    await setMin(pos, [{ productId: product.id, minStock: null }]);
    expect(await productOf(pos, product.id)).toMatchObject({
      minStock: null,
      stockLevel: 'healthy',
    });

    const invalid = await setMin(pos, [
      { productId: product.id, minStock: -1 },
    ]);
    expect(invalid.status).toBe(422);
    const foreign = await setMin(pos, [
      { productId: randomUUID(), minStock: 1 },
    ]);
    expect(foreign.status).toBe(404);
  });

  it('alerts once per downward crossing, to stock.adjust only', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const manager = await fixtures.addMember(
      owner.businessId,
      'branch_manager',
      [owner.mainBranchId],
    );
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const product = await pos.product(100, 6);
    const plain = await pos.product(100, 6);
    await setMin(pos, [{ productId: product.id, minStock: 5 }]);
    const session = await pos.open();

    // 6 → 4: cruza el mínimo.
    const sale = await pos.cashSale(
      session,
      [{ productId: product.id, quantity: 2 }],
      200,
    );
    const first = await lowAlerts(pos, owner.token, 1);
    expect(first).toHaveLength(1);
    expect(first[0].title).toMatch(/^Stock bajo: Producto/);
    expect(first[0].body).toMatch(/^Quedan 4 · mínimo 5 · /);
    expect(first[0].data).toMatchObject({ branchId: owner.mainBranchId });
    expect(await lowAlerts(pos, manager, 1)).toHaveLength(1);
    // Quien vende también se entera si tiene stock.adjust; el cajero no.
    expect(await lowAlerts(pos, cashier, 0)).toHaveLength(0);

    // 4 → 3: ya estaba bajo, no avisa de nuevo.
    await pos.cashSale(session, [{ productId: product.id, quantity: 1 }], 100);
    expect(await lowAlerts(pos, owner.token, 2)).toHaveLength(1);

    // Vuelve sobre el mínimo con una devolución; el próximo cruce avisa.
    const { cash } = await pos.methods();
    const back = await api.post(
      `/v1/sales/${sale.id}/returns`,
      {
        id: randomUUID(),
        cashSessionId: session,
        refundPaymentMethodId: cash.id,
        reason: 'Cambio',
        lines: [{ saleLineId: sale.lines[0].id, quantity: 2, restock: true }],
      },
      pos.as(),
    );
    expect(back.status).toBe(201);
    expect((await productOf(pos, product.id)).stock).toBe(5);
    await pos.cashSale(session, [{ productId: product.id, quantity: 1 }], 100);
    // 5 → 4 desde el mínimo justo no es un cruce; 5 ya estaba "en" el mínimo.
    expect(await lowAlerts(pos, owner.token, 2)).toHaveLength(1);

    // Un ajuste que lo deja en el mínimo desde arriba sí cruza.
    await api.post(
      '/v1/stock-movements',
      {
        id: randomUUID(),
        kind: 'adjustment',
        lines: [{ productId: product.id, delta: 3, reason: 'other' }],
      },
      pos.as(),
    );
    await api.post(
      '/v1/stock-movements',
      {
        id: randomUUID(),
        kind: 'adjustment',
        lines: [{ productId: product.id, delta: -3, reason: 'loss' }],
      },
      pos.as(),
    );
    expect(await lowAlerts(pos, owner.token, 2)).toHaveLength(2);

    // Sin mínimo propio no hay aviso, aunque quede bajo el umbral.
    await pos.cashSale(session, [{ productId: plain.id, quantity: 5 }], 500);
    expect(await lowAlerts(pos, owner.token, 3)).toHaveLength(2);
  });

  it('a transfer out of the branch also alerts', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const north = await fixtures.addBranch(owner);
    const product = await pos.product(100, 8);
    await setMin(pos, [{ productId: product.id, minStock: 5 }]);

    const created = await api.post(
      '/v1/stock-transfers',
      {
        id: randomUUID(),
        toBranchId: north,
        lines: [{ productId: product.id, quantity: 4 }],
      },
      pos.as(),
    );
    expect(created.status).toBe(201);
    const sent = await api.post(
      `/v1/stock-transfers/${created.body.data.id}/send`,
      undefined,
      pos.as(),
    );
    expect(sent.status).toBe(200);

    const alerts = await lowAlerts(pos, owner.token, 1);
    expect(alerts).toHaveLength(1);
    expect(alerts[0].body).toMatch(/^Quedan 4 · mínimo 5 · /);
  });

  it('lists what to reorder by last supplier, minus what is coming', async () => {
    const owner: OwnerWithBusiness = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    await db.query(
      `UPDATE business_settings SET low_stock_threshold = 0 WHERE business_id = $1`,
      [owner.businessId],
    );
    const stock = await fixtures.addMember(owner.businessId, 'stock', [
      owner.mainBranchId,
    ]);
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const supplier = (
      await api.post(
        '/v1/suppliers',
        { name: 'Distribuidora Andina', phone: '71234567' },
        pos.as(),
      )
    ).body.data as { id: string };

    const coming = await pos.product(100, 2);
    const empty = await pos.product(100, 0);
    const healthy = await pos.product(100, 10);
    await setMin(pos, [
      { productId: coming.id, minStock: 5 },
      { productId: empty.id, minStock: 3 },
      { productId: healthy.id, minStock: 5 },
    ]);
    // Una orden confirmada (sin recibir) trae 4 de `coming`.
    const orderId = randomUUID();
    await api.post(
      '/v1/purchase-orders',
      {
        id: orderId,
        branchId: owner.mainBranchId,
        supplierId: supplier.id,
        lines: [{ productId: coming.id, quantity: 4, unitCost: 20 }],
      },
      { ...pos.as(), idempotencyKey: orderId },
    );
    const confirmed = await api.post(
      `/v1/purchase-orders/${orderId}/confirm`,
      {},
      pos.as(),
    );
    expect(confirmed.status).toBe(200);

    const res = await api.get('/v1/stock/reorder', pos.as());
    expect(res.status).toBe(200);
    const list = res.body.data;
    expect(list).toMatchObject({ threshold: 0, count: 2 });
    expect(list.groups).toHaveLength(2);
    expect(list.groups[0].supplier).toEqual({
      id: supplier.id,
      name: 'Distribuidora Andina',
      phone: '71234567',
    });
    expect(list.groups[0].items).toEqual([
      expect.objectContaining({
        productId: coming.id,
        quantity: 2,
        minStock: 5,
        minSource: 'variant',
        incoming: 4,
        // Hasta 10 (el doble del mínimo), menos 2 en stock y 4 en camino.
        suggestedQuantity: 4,
        lastUnitCost: 20,
      }),
    ]);
    expect(list.groups[1]).toMatchObject({
      supplier: null,
      items: [
        expect.objectContaining({
          productId: empty.id,
          quantity: 0,
          suggestedQuantity: 6,
          lastUnitCost: null,
          lastPurchasedAt: null,
        }),
      ],
    });

    // Filtrado por proveedor.
    const bySupplier = await api.get(
      `/v1/stock/reorder?supplierId=${supplier.id}`,
      pos.as(),
    );
    expect(bySupplier.body.data.count).toBe(1);

    // Almacén repone pero no ve costos; el cajero no entra.
    const blind = await api.get('/v1/stock/reorder', pos.as(undefined, stock));
    expect(blind.status).toBe(200);
    expect(blind.body.data.groups[0].items[0]).not.toHaveProperty(
      'lastUnitCost',
    );
    const denied = await api.get(
      '/v1/stock/reorder',
      pos.as(undefined, cashier),
    );
    expect(denied.status).toBe(403);

    // Sin mínimo propio rige el umbral del negocio.
    await db.query(
      `UPDATE business_settings SET low_stock_threshold = 10 WHERE business_id = $1`,
      [owner.businessId],
    );
    await setMin(pos, [{ productId: healthy.id, minStock: null }]);
    const withThreshold = (await api.get('/v1/stock/reorder', pos.as())).body
      .data;
    const item = withThreshold.groups
      .flatMap((g: { items: Array<{ productId: string }> }) => g.items)
      .find((i: { productId: string }) => i.productId === healthy.id);
    expect(item).toMatchObject({
      quantity: 10,
      minStock: 10,
      minSource: 'business',
    });
  });
});
