import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

describe('Sales (B5)', () => {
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

  const newPos = async () => new Pos(api, await fixtures.ownerWithBusiness());

  const stockOf = async (pos: Pos, productId: string) =>
    (await api.get(`/v1/products/${productId}`, pos.as())).body.data
      .stock as number;

  it('sells with a split payment and server prices', async () => {
    const pos = await newPos();
    const { cash, qr } = await pos.methods();
    const shirt = await pos.product(89, 5);
    const sessionId = await pos.open(200);

    const quote = await api.post(
      '/v1/sales/quote',
      { discount: 10, lines: [{ productId: shirt.id, quantity: 2 }] },
      pos.as(),
    );
    expect(quote.status).toBe(200);
    expect(quote.body.data).toMatchObject({
      subtotal: 178,
      discount: 10,
      total: 168,
      lines: [{ unitPrice: 89, lineTotal: 168, stock: 5 }],
    });

    // Bs 168 = 100 en efectivo + 68 por QR.
    const sale = await pos.sell({
      cashSessionId: sessionId,
      discount: 10,
      lines: [{ productId: shirt.id, quantity: 2, expectedUnitPrice: 89 }],
      payments: [
        { paymentMethodId: cash.id, amount: 100, tendered: 100 },
        { paymentMethodId: qr.id, amount: 68, reference: 'QR-8812' },
      ],
    });
    expect(sale.status).toBe(201);
    expect(sale.body.data).toMatchObject({
      number: 1,
      displayNumber: '#0001',
      status: 'completed',
      subtotal: 178,
      discount: 10,
      total: 168,
      totalCost: 106,
      amountReceived: 168,
      change: 0,
      itemCount: 2,
      cashSessionId: sessionId,
    });
    expect(sale.body.data.lines[0]).toMatchObject({
      variantId: null,
      unitPrice: 89,
      discountAmount: 10,
      lineTotal: 168,
      unitCost: 53,
      returnableQuantity: 2,
    });
    expect(
      sale.body.data.payments.map((p: { amount: number }) => p.amount),
    ).toEqual([100, 68]);
    expect(await stockOf(pos, shirt.id)).toBe(3);
    // El esperado de la caja sube 100.
    expect((await pos.summary(sessionId)).body.data.expectedAmount).toBe(300);
  });

  it('validates payments, discount permission and prices', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const { cash, qr } = await pos.methods();
    const shirt = await pos.product(100, 5);
    const sessionId = await pos.open(0);
    const line = [{ productId: shirt.id, quantity: 1 }];

    const mismatch = await pos.sell({
      cashSessionId: sessionId,
      lines: line,
      payments: [{ paymentMethodId: cash.id, amount: 90 }],
    });
    expect(mismatch.body.code).toBe('paymentsMismatch');

    const change = await pos.sell({
      cashSessionId: sessionId,
      lines: line,
      payments: [{ paymentMethodId: qr.id, amount: 100, tendered: 120 }],
    });
    expect(change.body.code).toBe('changeOnNonCash');

    const empty = await pos.sell({
      cashSessionId: sessionId,
      lines: [],
      payments: [],
    });
    expect(empty.body.code).toBe('emptyCart');

    // Precio de sucursal: la app vio 100, el servidor cobra 120.
    await api.put(
      `/v1/branches/${owner.mainBranchId}/prices`,
      { items: [{ productId: shirt.id, price: 120 }] },
      pos.as(),
    );
    const changed = await pos.sell({
      cashSessionId: sessionId,
      lines: [{ productId: shirt.id, quantity: 1, expectedUnitPrice: 100 }],
      payments: [{ paymentMethodId: cash.id, amount: 100 }],
    });
    expect(changed.status).toBe(409);
    expect(changed.body.code).toBe('priceChanged');
    expect(changed.body.details.lines[0]).toMatchObject({
      expected: 100,
      current: 120,
    });

    // Sin `sale.discount` (el cajero sí lo tiene; el encargado de stock no vende).
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    await db.query(
      `DELETE FROM role_permissions rp USING roles r
       WHERE rp.role_id = r.id AND r.business_id = $1
         AND r.template_key = 'cashier' AND rp.permission_key = 'sale.discount'`,
      [owner.businessId],
    );
    const noDiscount = await pos.sell(
      {
        cashSessionId: sessionId,
        discount: 10,
        lines: line,
        payments: [{ paymentMethodId: cash.id, amount: 110 }],
      },
      { token: cashier },
    );
    expect(noDiscount.status).toBe(403);

    // El cajero no ve costos.
    const sold = await pos.sell(
      {
        cashSessionId: sessionId,
        lines: line,
        payments: [{ paymentMethodId: cash.id, amount: 120 }],
      },
      { token: cashier },
    );
    expect(sold.status).toBe(201);
    expect(sold.body.data.totalCost).toBeUndefined();
    expect(sold.body.data.lines[0].unitCost).toBeUndefined();
  });

  it('saves nothing without stock and does not duplicate on retry', async () => {
    const pos = await newPos();
    const { cash } = await pos.methods();
    const shirt = await pos.product(50, 2);
    const sessionId = await pos.open(0);

    const short = await pos.sell({
      cashSessionId: sessionId,
      lines: [{ productId: shirt.id, quantity: 3 }],
      payments: [{ paymentMethodId: cash.id, amount: 150 }],
    });
    expect(short.status).toBe(409);
    expect(short.body.code).toBe('insufficientStock');
    const [{ count }] = await db.query(
      `SELECT COUNT(*)::int AS count FROM sales WHERE branch_id = $1`,
      [pos.owner.mainBranchId],
    );
    expect(count).toBe(0);

    const body = {
      id: randomUUID(),
      soldAt: new Date().toISOString(),
      cashSessionId: sessionId,
      lines: [{ productId: shirt.id, quantity: 1 }],
      payments: [{ paymentMethodId: cash.id, amount: 50 }],
    };
    const first = await api.post('/v1/sales', body, pos.as());
    const again = await api.post('/v1/sales', body, pos.as());
    expect(first.status).toBe(201);
    expect(again.body.data.id).toBe(first.body.data.id);
    expect(again.body.data.number).toBe(1);
    expect(await stockOf(pos, shirt.id)).toBe(1);
  });

  it('numbers sales per branch and requires a session', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const { cash } = await pos.methods();
    const second = await fixtures.addBranch(owner);
    const shirt = await pos.product(10, 5);
    await api.post(
      '/v1/stock-transfers',
      {
        id: randomUUID(),
        toBranchId: second,
        lines: [{ productId: shirt.id, quantity: 2 }],
      },
      pos.as(),
    );
    const transfers = await api.get('/v1/stock-transfers', pos.as());
    await api.post(
      `/v1/stock-transfers/${transfers.body.data[0].id}/send`,
      {},
      pos.as(),
    );
    await api.post(
      `/v1/stock-transfers/${transfers.body.data[0].id}/receive`,
      {},
      pos.as(second),
    );

    const s1 = await pos.open(0);
    const s2 = await pos.open(0, second);
    const sale = (sessionId: string, branchId: string) =>
      pos.sell(
        {
          cashSessionId: sessionId,
          lines: [{ productId: shirt.id, quantity: 1 }],
          payments: [{ paymentMethodId: cash.id, amount: 10 }],
        },
        { branchId },
      );
    expect((await sale(s1, owner.mainBranchId)).body.data.displayNumber).toBe(
      '#0001',
    );
    expect((await sale(s1, owner.mainBranchId)).body.data.number).toBe(2);
    expect((await sale(s2, second)).body.data.displayNumber).toBe('#0001');

    // La sesión de otra sucursal no sirve.
    const wrong = await sale(s1, second);
    expect(wrong.status).toBe(403);

    // Sin sesión: solo con `allowSaleWithoutSession`.
    const none = () =>
      pos.sell({
        lines: [{ productId: shirt.id, quantity: 1 }],
        payments: [{ paymentMethodId: cash.id, amount: 10 }],
      });
    expect((await none()).body.code).toBe('cashSessionRequired');
    await api.patch(
      '/v1/business/settings',
      { allowSaleWithoutSession: true },
      pos.as(),
    );
    const free = await none();
    expect(free.status).toBe(201);
    expect(free.body.data.cashSessionId).toBeNull();
  });

  it('cancels while the session is open and gives the stock back', async () => {
    const pos = await newPos();
    const { cash } = await pos.methods();
    const shirt = await pos.product(40, 5);
    const sessionId = await pos.open(100);
    const sale = await pos.cashSale(
      sessionId,
      [{ productId: shirt.id, quantity: 2 }],
      80,
    );
    expect((await pos.summary(sessionId)).body.data.expectedAmount).toBe(180);

    const noReason = await api.post(
      `/v1/sales/${sale.id}/cancel`,
      { reason: '  ' },
      pos.as(),
    );
    expect(noReason.body.code).toBe('reasonRequired');

    const cancelled = await api.post(
      `/v1/sales/${sale.id}/cancel`,
      { reason: 'Se cobró dos veces' },
      pos.as(),
    );
    expect(cancelled.status).toBe(200);
    expect(cancelled.body.data.status).toBe('cancelled');
    expect(cancelled.body.data.cancellation.reason).toBe('Se cobró dos veces');
    expect(await stockOf(pos, shirt.id)).toBe(5);
    expect((await pos.summary(sessionId)).body.data.expectedAmount).toBe(100);

    const twice = await api.post(
      `/v1/sales/${sale.id}/cancel`,
      { reason: 'Otra vez' },
      pos.as(),
    );
    expect(twice.body.code).toBe('saleAlreadyCancelled');

    // Con devoluciones no se anula; con la sesión cerrada tampoco.
    const other = await pos.cashSale(
      sessionId,
      [{ productId: shirt.id, quantity: 2 }],
      80,
    );
    await api.post(
      `/v1/sales/${other.id}/returns`,
      {
        id: randomUUID(),
        cashSessionId: sessionId,
        refundPaymentMethodId: cash.id,
        reason: 'Talla',
        lines: [{ saleLineId: other.lines[0].id, quantity: 1 }],
      },
      pos.as(),
    );
    const withReturns = await api.post(
      `/v1/sales/${other.id}/cancel`,
      { reason: 'Error' },
      pos.as(),
    );
    expect(withReturns.body.code).toBe('saleHasReturns');

    const last = await pos.cashSale(
      sessionId,
      [{ productId: shirt.id, quantity: 1 }],
      40,
    );
    await api.post(
      `/v1/cash-sessions/${sessionId}/close`,
      { countedAmount: 0 },
      pos.as(),
    );
    const closed = await api.post(
      `/v1/sales/${last.id}/cancel`,
      { reason: 'Error' },
      pos.as(),
    );
    expect(closed.body.code).toBe('saleCancelWindowClosed');
  });

  it('accumulates returns with prorated amounts', async () => {
    const pos = await newPos();
    const { cash, qr } = await pos.methods();
    const a = await pos.product(100, 5);
    const b = await pos.product(50, 5);
    const sessionId = await pos.open(500);
    const sale = await pos.sell({
      cashSessionId: sessionId,
      discount: 10,
      lines: [
        { productId: a.id, quantity: 2 },
        { productId: b.id, quantity: 1 },
      ],
      payments: [{ paymentMethodId: qr.id, amount: 240 }],
    });
    expect(sale.status).toBe(201);
    // 10 sobre 200 y 50: 8,00 y 2,00.
    const [lineA, lineB] = sale.body.data.lines;
    expect([lineA.discountAmount, lineB.discountAmount]).toEqual([8, 2]);

    const giveBack = (quantity: number, methodId = qr.id, restock = true) =>
      api.post(
        `/v1/sales/${sale.body.data.id}/returns`,
        {
          id: randomUUID(),
          cashSessionId: sessionId,
          refundPaymentMethodId: methodId,
          reason: 'Defecto',
          lines: [{ saleLineId: lineA.id, quantity, restock }],
        },
        pos.as(),
      );

    const first = await giveBack(1);
    expect(first.status).toBe(201);
    expect(first.body.data.return).toMatchObject({
      displayNumber: 'D-0001',
      amount: 96,
      units: 1,
    });
    expect(first.body.data.sale.status).toBe('partiallyReturned');
    expect(await stockOf(pos, a.id)).toBe(4);

    // Sin volver al stock; las últimas unidades devuelven lo que queda.
    const second = await giveBack(1, cash.id, false);
    expect(second.body.data.return.amount).toBe(96);
    expect(second.body.data.sale.lines[0].returnableQuantity).toBe(0);
    expect(second.body.data.sale.refundedTotal).toBe(192);
    expect(await stockOf(pos, a.id)).toBe(4);

    const third = await giveBack(1);
    expect(third.status).toBe(409);
    expect(third.body.code).toBe('returnQuantityExceeded');

    // Lo que queda de la línea B devuelve todo → `returned`.
    const rest = await api.post(
      `/v1/sales/${sale.body.data.id}/returns`,
      {
        id: randomUUID(),
        cashSessionId: sessionId,
        refundPaymentMethodId: qr.id,
        reason: 'Defecto',
        lines: [{ saleLineId: lineB.id, quantity: 1 }],
      },
      pos.as(),
    );
    expect(rest.body.data.sale.status).toBe('returned');
    expect(rest.body.data.sale.refundedTotal).toBe(240);
  });

  it('checks the refund method, empty returns and the return window', async () => {
    const pos = await newPos();
    const { cash } = await pos.methods();
    const card = await api.post(
      '/v1/payment-methods',
      { type: 'card', name: 'Tarjeta' },
      pos.as(),
    );
    const shirt = await pos.product(30, 5);
    const sessionId = await pos.open(100);
    const sale = await pos.cashSale(
      sessionId,
      [{ productId: shirt.id, quantity: 1 }],
      30,
    );
    const ret = (body: Record<string, unknown>) =>
      api.post(
        `/v1/sales/${sale.id}/returns`,
        {
          id: randomUUID(),
          cashSessionId: sessionId,
          refundPaymentMethodId: cash.id,
          reason: 'Defecto',
          lines: [{ saleLineId: sale.lines[0].id, quantity: 1 }],
          ...body,
        },
        pos.as(),
      );

    expect(
      (await ret({ refundPaymentMethodId: card.body.data.id })).body.code,
    ).toBe('invalidRefundMethod');
    expect(
      (await ret({ lines: [{ saleLineId: sale.lines[0].id, quantity: 0 }] }))
        .body.code,
    ).toBe('emptyReturn');

    await db.query(
      `UPDATE sales SET sold_at = now() - interval '40 days' WHERE id = $1`,
      [sale.id],
    );
    expect((await ret({})).body.code).toBe('returnWindowClosed');
  });

  it('lists, summarizes and builds the receipt', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const { cash, qr } = await pos.methods();
    const shirt = await pos.product(50, 10);
    const sessionId = await pos.open(0);
    const cashSale = await pos.cashSale(
      sessionId,
      [{ productId: shirt.id, quantity: 2 }],
      100,
    );
    const qrSale = await pos.sell({
      cashSessionId: sessionId,
      lines: [{ productId: shirt.id, quantity: 1 }],
      payments: [{ paymentMethodId: qr.id, amount: 50 }],
    });
    const cancelled = await pos.cashSale(
      sessionId,
      [{ productId: shirt.id, quantity: 1 }],
      50,
    );
    await api.post(
      `/v1/sales/${cancelled.id}/cancel`,
      { reason: 'Error' },
      pos.as(),
    );
    await api.post(
      `/v1/sales/${cashSale.id}/returns`,
      {
        id: randomUUID(),
        cashSessionId: sessionId,
        refundPaymentMethodId: cash.id,
        reason: 'Talla',
        lines: [{ saleLineId: cashSale.lines[0].id, quantity: 1 }],
      },
      pos.as(),
    );

    const summary = await api.get('/v1/sales/summary', pos.as());
    expect(summary.status).toBe(200);
    expect(summary.body.data).toMatchObject({
      saleCount: 2,
      soldUnits: 3,
      total: 100,
      cashTotal: 50,
      refundCount: 1,
      refundTotal: 50,
    });
    expect(summary.body.data.totalsByMethod).toEqual(
      expect.arrayContaining([
        expect.objectContaining({ id: cash.id, amount: 50 }),
        expect.objectContaining({ id: qr.id, amount: 50 }),
      ]),
    );

    const page1 = await api.get('/v1/sales?limit=2', pos.as());
    expect(page1.body.data.items).toHaveLength(2);
    expect(page1.body.data.items[0].id).toBe(cancelled.id);
    const page2 = await api.get(
      `/v1/sales?limit=2&cursor=${page1.body.data.nextCursor}`,
      pos.as(),
    );
    expect(page2.body.data.items.map((s: { id: string }) => s.id)).toEqual([
      cashSale.id,
    ]);
    const byMethod = await api.get(
      `/v1/sales?paymentMethodId=${qr.id}`,
      pos.as(),
    );
    expect(byMethod.body.data.items.map((s: { id: string }) => s.id)).toEqual([
      qrSale.body.data.id,
    ]);
    const byStatus = await api.get(
      '/v1/sales?status=partiallyReturned',
      pos.as(),
    );
    expect(byStatus.body.data.items).toHaveLength(1);

    const receipt = await api.get(`/v1/sales/${cashSale.id}/receipt`, pos.as());
    expect(receipt.body.data.business.name).toBe('Ferretería El Clavo');
    expect(receipt.body.data.sale.totalCost).toBeUndefined();
    expect(receipt.body.data.sale.returns[0].displayNumber).toBe('D-0001');

    // Un cajero solo ve sus ventas.
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const mine = await api.get(
      '/v1/sales',
      pos.as(owner.mainBranchId, cashier),
    );
    expect(mine.body.data.items).toHaveLength(0);
    expect(
      (
        await api.get(
          `/v1/sales/${cashSale.id}`,
          pos.as(owner.mainBranchId, cashier),
        )
      ).status,
    ).toBe(404);
    const returns = await api.get('/v1/returns', pos.as());
    expect(returns.body.data[0].saleNumber).toBe(cashSale.number);
  });
});
