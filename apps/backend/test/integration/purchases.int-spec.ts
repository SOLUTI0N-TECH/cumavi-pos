import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api, RequestOptions } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

interface OrderLine {
  id: string;
  quantityOrdered: number;
  quantityReceived: number;
  quantityPending: number;
  effectiveUnitCost: number;
}

describe('Purchase orders (B9)', () => {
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

  async function setup(mode = 'last') {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    await db.query(
      `UPDATE business_settings SET cost_update_mode = $2 WHERE business_id = $1`,
      [owner.businessId, mode],
    );
    const supplier = (
      await api.post(
        '/v1/suppliers',
        { name: 'Distribuidora Andina', phone: '71234567' },
        pos.as(),
      )
    ).body.data as { id: string };
    return { owner, pos, supplier };
  }

  const order = (
    pos: Pos,
    body: Record<string, unknown>,
    options: Partial<RequestOptions> = {},
  ) => {
    const id = randomUUID();
    return api.post(
      '/v1/purchase-orders',
      { id, branchId: pos.as().branchId, ...body },
      { ...pos.as(), idempotencyKey: id, ...options },
    );
  };

  const action = (
    pos: Pos,
    id: string,
    name: 'confirm' | 'cancel',
    body: Record<string, unknown> = {},
    options: Partial<RequestOptions> = {},
  ) =>
    api.post(`/v1/purchase-orders/${id}/${name}`, body, {
      ...pos.as(),
      ...options,
    });

  const receive = (
    pos: Pos,
    id: string,
    lines: Array<{ orderLineId: string; quantity: number }>,
    options: Partial<RequestOptions> & { receiptId?: string } = {},
  ) => {
    const receiptId = options.receiptId ?? randomUUID();
    return api.post(
      `/v1/purchase-orders/${id}/receipts`,
      { id: receiptId, lines },
      { ...pos.as(), idempotencyKey: receiptId, ...options },
    );
  };

  const productOf = async (pos: Pos, productId: string) =>
    (await api.get(`/v1/products/${productId}`, pos.as())).body.data as {
      stock: number;
      costPrice: number;
    };

  async function confirmed(
    pos: Pos,
    supplierId: string,
    productId: string,
    quantity = 10,
    unitCost = 20,
  ) {
    const created = await order(pos, {
      supplierId,
      lines: [{ productId, quantity, unitCost }],
    });
    expect(created.status).toBe(201);
    const res = await action(pos, created.body.data.id, 'confirm');
    expect(res.status).toBe(200);
    return res.body.data as { id: string; lines: OrderLine[] };
  }

  it('creates a draft with totals, edits it and confirms it (COM-R1/R2)', async () => {
    const { owner, pos, supplier } = await setup();
    const a = await pos.product(100, 0);
    const b = await pos.product(50, 0);

    const created = await order(pos, {
      supplierId: supplier.id,
      expectedDate: '2026-12-20',
      discountAmount: 10,
      taxAmount: 3,
      note: 'Pedido de fin de año',
      lines: [
        { productId: a.id, quantity: 10, unitCost: 20 },
        { productId: b.id, quantity: 3, unitCost: 10, discountAmount: 5 },
      ],
    });
    expect(created.status).toBe(201);
    const draft = created.body.data;
    expect(draft).toMatchObject({
      displayNumber: 'OC-0001',
      status: 'draft',
      paymentStatus: 'unpaid',
      branch: { id: owner.mainBranchId },
      supplier: { id: supplier.id, phone: '71234567' },
      expectedDate: '2026-12-20',
      subtotal: 225,
      discountAmount: 10,
      taxAmount: 3,
      total: 218,
      balance: 218,
      lineCount: 2,
      unitsOrdered: 13,
      createdBy: { name: 'Usuario Prueba' },
    });
    expect(draft.lines[1]).toMatchObject({
      quantityOrdered: 3,
      lineTotal: 25,
      discountAmount: 5,
    });

    const edited = await api.put(
      `/v1/purchase-orders/${draft.id}`,
      {
        supplierId: supplier.id,
        lines: [{ productId: a.id, quantity: 12, unitCost: 20 }],
      },
      pos.as(),
    );
    expect(edited.status).toBe(200);
    expect(edited.body.data).toMatchObject({
      total: 240,
      lineCount: 1,
      expectedDate: null,
    });

    const confirm = await action(pos, draft.id, 'confirm');
    expect(confirm.body.data.status).toBe('confirmed');
    const again = await api.put(
      `/v1/purchase-orders/${draft.id}`,
      {
        supplierId: supplier.id,
        lines: [{ productId: a.id, quantity: 1, unitCost: 1 }],
      },
      pos.as(),
    );
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('invalidPurchaseTransition');
  });

  it('validates the draft', async () => {
    const { pos, supplier } = await setup();
    const product = await pos.product();
    const line = { productId: product.id, quantity: 2, unitCost: 10 };
    const cases: Array<[Record<string, unknown>, number, string]> = [
      [{ supplierId: supplier.id, lines: [] }, 422, 'emptyGoodsReceipt'],
      [{ supplierId: randomUUID(), lines: [line] }, 404, 'supplierNotFound'],
      [
        { supplierId: supplier.id, lines: [line, line] },
        422,
        'validationFailed',
      ],
      [
        { supplierId: supplier.id, lines: [{ ...line, discountAmount: 21 }] },
        422,
        'invalidDiscount',
      ],
      [
        { supplierId: supplier.id, discountAmount: 21, lines: [line] },
        422,
        'invalidDiscount',
      ],
      [
        { supplierId: supplier.id, lines: [{ ...line, quantity: 0 }] },
        422,
        'validationFailed',
      ],
    ];
    for (const [body, status, code] of cases) {
      const res = await order(pos, body);
      expect({ status: res.status, code: res.body.code }).toEqual({
        status,
        code,
      });
    }
  });

  it('receives in parts and updates stock and cost (acceptance)', async () => {
    const { pos, supplier } = await setup('last');
    const product = await pos.product(100, 0);
    const po = await confirmed(pos, supplier.id, product.id);
    const lineId = po.lines[0].id;

    const first = await receive(pos, po.id, [
      { orderLineId: lineId, quantity: 6 },
    ]);
    expect(first.status).toBe(200);
    expect(first.body.data).toMatchObject({
      status: 'partiallyReceived',
      receivedAmount: 120,
      unitsReceived: 6,
      lines: [{ quantityReceived: 6, quantityPending: 4 }],
      receipts: [
        { lines: [{ orderLineId: lineId, quantity: 6, unitCost: 20 }] },
      ],
    });
    expect(await productOf(pos, product.id)).toMatchObject({
      stock: 6,
      costPrice: 20,
    });

    const exceeded = await receive(pos, po.id, [
      { orderLineId: lineId, quantity: 5 },
    ]);
    expect(exceeded.status).toBe(409);
    expect(exceeded.body.code).toBe('receiveQuantityExceeded');
    expect(exceeded.body.details).toMatchObject({ pending: 4 });

    const rest = await receive(pos, po.id, [
      { orderLineId: lineId, quantity: 4 },
    ]);
    expect(rest.body.data).toMatchObject({
      status: 'received',
      receivedAmount: 200,
    });

    const [movement] = await db.query(
      `SELECT type, source_type, unit_cost, note FROM stock_movements
       WHERE product_id = $1 AND type = 'purchase' ORDER BY created_at LIMIT 1`,
      [product.id],
    );
    expect(movement).toEqual({
      type: 'purchase',
      source_type: 'purchase_receipt',
      unit_cost: '20.00',
      note: 'Compra OC-0001 · Distribuidora Andina',
    });

    const late = await receive(pos, po.id, [
      { orderLineId: lineId, quantity: 1 },
    ]);
    expect(late.body.code).toBe('invalidPurchaseTransition');
  });

  it('averages the cost with the effective unit cost', async () => {
    const { pos, supplier } = await setup('average');
    // 10 u a Bs 10 en stock.
    const product = await pos.product(100, 0);
    await api.post(
      '/v1/stock-movements',
      {
        id: randomUUID(),
        kind: 'receipt',
        lines: [{ productId: product.id, quantity: 10, unitCost: 10 }],
      },
      pos.as(),
    );
    // 10 u a Bs 22 con Bs 20 de descuento global: Bs 20 efectivos.
    const created = await order(pos, {
      supplierId: supplier.id,
      discountAmount: 20,
      lines: [{ productId: product.id, quantity: 10, unitCost: 22 }],
    });
    const po = (await action(pos, created.body.data.id, 'confirm')).body.data;
    expect(po.lines[0].effectiveUnitCost).toBe(20);

    await receive(pos, po.id, [{ orderLineId: po.lines[0].id, quantity: 10 }]);
    expect(await productOf(pos, product.id)).toMatchObject({
      stock: 20,
      costPrice: 15,
    });
  });

  it('receives once per receipt id and never more than ordered', async () => {
    const { pos, supplier } = await setup();
    const product = await pos.product(100, 0);
    const po = await confirmed(pos, supplier.id, product.id, 5);
    const lineId = po.lines[0].id;

    const receiptId = randomUUID();
    const one = await receive(
      pos,
      po.id,
      [{ orderLineId: lineId, quantity: 2 }],
      {
        receiptId,
      },
    );
    const retry = await receive(
      pos,
      po.id,
      [{ orderLineId: lineId, quantity: 2 }],
      { receiptId },
    );
    expect(retry.body).toEqual(one.body);
    expect((await productOf(pos, product.id)).stock).toBe(2);

    // Dos recepciones de 3 a la vez: solo una cabe.
    const results = await Promise.all([
      receive(pos, po.id, [{ orderLineId: lineId, quantity: 3 }]),
      receive(pos, po.id, [{ orderLineId: lineId, quantity: 3 }]),
    ]);
    expect(results.map((r) => r.status).sort()).toEqual([200, 409]);
    expect((await productOf(pos, product.id)).stock).toBe(5);
  });

  it('receives only at the destination branch, with purchase.receive', async () => {
    const { owner, pos, supplier } = await setup();
    const north = await fixtures.addBranch(owner);
    const product = await pos.product(100, 0);
    const po = await confirmed(pos, supplier.id, product.id);
    const lineId = po.lines[0].id;

    const elsewhere = await receive(
      pos,
      po.id,
      [{ orderLineId: lineId, quantity: 1 }],
      { branchId: north },
    );
    expect(elsewhere.status).toBe(403);
    expect(elsewhere.body.code).toBe('branchForbidden');

    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const denied = await receive(
      pos,
      po.id,
      [{ orderLineId: lineId, quantity: 1 }],
      { token: cashier },
    );
    expect(denied.status).toBe(403);

    // Almacén recibe, pero no crea ni confirma.
    const stock = await fixtures.addMember(owner.businessId, 'stock', [
      owner.mainBranchId,
    ]);
    const ok = await receive(
      pos,
      po.id,
      [{ orderLineId: lineId, quantity: 1 }],
      { token: stock },
    );
    expect(ok.status).toBe(200);
    const create = await order(
      pos,
      {
        supplierId: supplier.id,
        lines: [{ productId: product.id, quantity: 1, unitCost: 1 }],
      },
      { token: stock },
    );
    expect(create.status).toBe(403);
    // El encargado crea, pero no confirma.
    const manager = await fixtures.addMember(
      owner.businessId,
      'branch_manager',
      [owner.mainBranchId],
    );
    const draft = await order(
      pos,
      {
        supplierId: supplier.id,
        lines: [{ productId: product.id, quantity: 1, unitCost: 1 }],
      },
      { token: manager },
    );
    expect(draft.status).toBe(201);
    expect(
      (await action(pos, draft.body.data.id, 'confirm', {}, { token: manager }))
        .status,
    ).toBe(403);
  });

  it('cancels without receipts, or closes with what is pending (COM-R6)', async () => {
    const { pos, supplier } = await setup();
    const product = await pos.product(100, 0);

    const empty = await confirmed(pos, supplier.id, product.id);
    const cancelled = await action(pos, empty.id, 'cancel', {
      reason: 'El proveedor no tiene stock',
    });
    expect(cancelled.body.data).toMatchObject({
      status: 'cancelled',
      closedWithPending: false,
      cancelReason: 'El proveedor no tiene stock',
      amountDue: 0,
      balance: 0,
    });

    const partial = await confirmed(pos, supplier.id, product.id);
    await receive(pos, partial.id, [
      { orderLineId: partial.lines[0].id, quantity: 6 },
    ]);
    const closed = await action(pos, partial.id, 'cancel', {});
    expect(closed.body.data).toMatchObject({
      status: 'received',
      closedWithPending: true,
      total: 200,
      receivedAmount: 120,
      amountDue: 120,
    });
    expect((await productOf(pos, product.id)).stock).toBe(6);

    const twice = await action(pos, closed.body.data.id, 'confirm');
    expect(twice.body.code).toBe('invalidPurchaseTransition');

    const audit = await db.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY created_at`,
      [partial.id],
    );
    expect(audit.map((r: { action: string }) => r.action)).toEqual([
      'purchase.confirmed',
      'purchase.received',
      'purchase.closed',
    ]);
  });

  it('lists newest first with filters and a cursor', async () => {
    const { owner, pos, supplier } = await setup();
    const product = await pos.product(100, 0);
    const line = { productId: product.id, quantity: 1, unitCost: 5 };
    const ids: string[] = [];
    for (let i = 0; i < 3; i++) {
      ids.push(
        (await order(pos, { supplierId: supplier.id, lines: [line] })).body.data
          .id,
      );
    }
    await action(pos, ids[0], 'confirm');

    const first = await api.get('/v1/purchase-orders?limit=2', pos.as());
    expect(first.body.data.items.map((o: { id: string }) => o.id)).toEqual([
      ids[2],
      ids[1],
    ]);
    const next = await api.get(
      `/v1/purchase-orders?limit=2&cursor=${first.body.data.nextCursor}`,
      pos.as(),
    );
    expect(next.body.data).toMatchObject({
      items: [{ id: ids[0], status: 'confirmed' }],
      nextCursor: null,
    });

    const drafts = await api.get('/v1/purchase-orders?status=draft', pos.as());
    expect(drafts.body.data.items).toHaveLength(2);
    const confirmedOnes = await api.get(
      `/v1/purchase-orders?status=confirmed,partiallyReceived&supplierId=${supplier.id}`,
      pos.as(),
    );
    expect(confirmedOnes.body.data.items).toHaveLength(1);

    // Otro negocio no la ve.
    const other = new Pos(api, await fixtures.ownerWithBusiness());
    const foreign = await api.get(`/v1/purchase-orders/${ids[0]}`, other.as());
    expect(foreign.status).toBe(404);
    expect(foreign.body.code).toBe('purchaseOrderNotFound');
    expect(owner.businessId).toBeDefined();
  });

  it('notifies the destination branch when goods arrive', async () => {
    const { owner, pos, supplier } = await setup();
    const product = await pos.product(100, 0);
    const po = await confirmed(pos, supplier.id, product.id, 2);
    const stock = await fixtures.addMember(owner.businessId, 'stock', [
      owner.mainBranchId,
    ]);

    await receive(pos, po.id, [{ orderLineId: po.lines[0].id, quantity: 2 }]);
    // El aviso sale después del commit, en segundo plano.
    let items: Array<{ type: string; title: string; body: string }> = [];
    for (let i = 0; i < 20 && !items.length; i++) {
      await new Promise((resolve) => setTimeout(resolve, 50));
      items = (await api.get('/v1/notifications', pos.as(undefined, stock)))
        .body.data.items;
    }
    expect(items[0]).toMatchObject({
      type: 'purchase.received',
      title: 'Llegó mercadería de OC-0001',
      body: 'Distribuidora Andina · 2 unidades · completa',
    });
  });
});
