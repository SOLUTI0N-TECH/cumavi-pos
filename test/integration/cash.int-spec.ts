import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

describe('Cash sessions (B4)', () => {
  let app: NestFastifyApplication;
  let api: Api;
  let fixtures: Fixtures;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
    fixtures = new Fixtures(api, app.get(DataSource));
  });

  afterAll(async () => {
    await app.close();
  });

  const newPos = async () => new Pos(api, await fixtures.ownerWithBusiness());

  it('opens a register only once, even with two requests at the same time', async () => {
    const pos = await newPos();
    const cashRegisterId = await pos.register();
    const open = () =>
      api.post(
        '/v1/cash-sessions',
        { id: randomUUID(), cashRegisterId, openingAmount: 100 },
        pos.as(),
      );
    const results = await Promise.all([open(), open()]);
    expect(results.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(results.find((r) => r.status === 409)!.body.code).toBe(
      'cashSessionAlreadyOpen',
    );

    const current = await api.get(
      `/v1/cash-registers/${cashRegisterId}/current-session`,
      pos.as(),
    );
    expect(current.body.data).toMatchObject({
      status: 'open',
      openingAmount: 100,
      cashRegister: { id: cashRegisterId, name: 'Caja 1' },
    });

    // El selector de caja muestra la sesión abierta.
    const registers = await api.get(
      `/v1/branches/${pos.owner.mainBranchId}/cash-registers`,
      pos.as(),
    );
    expect(registers.body.data[0].openSession.id).toBe(current.body.data.id);

    // Reintento con el mismo id: misma sesión.
    const retry = await api.post(
      '/v1/cash-sessions',
      { id: current.body.data.id, cashRegisterId, openingAmount: 100 },
      pos.as(),
    );
    expect(retry.status).toBe(201);

    const negative = await api.post(
      '/v1/cash-sessions',
      { id: randomUUID(), cashRegisterId, openingAmount: -1 },
      pos.as(),
    );
    expect(negative.body.code).toBe('negativeOpeningAmount');
  });

  it('computes the expected cash like the doc example and closes blind', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const asCashier = pos.as(owner.mainBranchId, cashier);
    const { cash, qr } = await pos.methods();
    const a = await pos.product(150);
    const b = await pos.product(80);
    const c = await pos.product(30);
    const sessionId = await pos.open(200, owner.mainBranchId, cashier);

    // Efectivo 150 con cambio sobre 200, QR 80 y QR 30.
    const cashSale = await pos.sell(
      {
        cashSessionId: sessionId,
        lines: [{ productId: a.id, quantity: 1 }],
        payments: [{ paymentMethodId: cash.id, amount: 150, tendered: 200 }],
      },
      { token: cashier },
    );
    expect(cashSale.status).toBe(201);
    expect(cashSale.body.data.change).toBe(50);
    for (const product of [b, c]) {
      const sale = await pos.sell(
        {
          cashSessionId: sessionId,
          lines: [{ productId: product.id, quantity: 1 }],
          payments: [
            {
              paymentMethodId: qr.id,
              amount: product === b ? 80 : 30,
            },
          ],
        },
        { token: cashier },
      );
      expect(sale.status).toBe(201);
      if (product === c) {
        // Devolución en efectivo de Bs 30 (el efectivo siempre se permite).
        const ret = await api.post(
          `/v1/sales/${sale.body.data.id}/returns`,
          {
            id: randomUUID(),
            cashSessionId: sessionId,
            refundPaymentMethodId: cash.id,
            reason: 'No le quedó',
            lines: [{ saleLineId: sale.body.data.lines[0].id, quantity: 1 }],
          },
          pos.as(),
        );
        expect(ret.status).toBe(201);
      }
    }
    const out = await api.post(
      `/v1/cash-sessions/${sessionId}/movements`,
      {
        id: randomUUID(),
        type: 'out',
        amount: 50,
        reason: 'expense',
        description: 'Bolsas',
      },
      asCashier,
    );
    expect(out.status).toBe(201);

    // Encargado (dueño) ve el esperado: 200 + 150 − 30 − 50 = 270.
    const summary = await pos.summary(sessionId);
    expect(summary.body.data).toMatchObject({
      openingAmount: 200,
      cashIn: 0,
      cashOut: 50,
      expectedAmount: 270,
      sales: { count: 3 },
      refunds: { count: 1 },
    });
    const byMethod = summary.body.data.sales.byMethod;
    expect(byMethod).toEqual([
      expect.objectContaining({ methodId: cash.id, amount: 150 }),
      expect.objectContaining({ methodId: qr.id, amount: 110 }),
    ]);

    // El cajero cierra a ciegas.
    const blind = await pos.summary(sessionId, { token: cashier });
    expect(blind.status).toBe(200);
    expect(blind.body.data.expectedAmount).toBeNull();

    const closed = await api.post(
      `/v1/cash-sessions/${sessionId}/close`,
      { countedAmount: 265, note: 'Faltan 5' },
      asCashier,
    );
    expect(closed.status).toBe(201);
    expect(closed.body.data).toMatchObject({
      status: 'closed',
      countedAmount: 265,
      expectedAmount: 270,
      difference: -5,
      closingNote: 'Faltan 5',
    });
    expect(closed.body.data.snapshot.sales.count).toBe(3);

    // Cerrada: no admite ventas ni otro cierre.
    const late = await pos.sell(
      {
        cashSessionId: sessionId,
        lines: [{ productId: a.id, quantity: 1 }],
        payments: [{ paymentMethodId: cash.id, amount: 150 }],
      },
      { token: cashier },
    );
    expect(late.status).toBe(409);
    expect(late.body.code).toBe('cashSessionNotOpen');
    const again = await api.post(
      `/v1/cash-sessions/${sessionId}/close`,
      { countedAmount: 265 },
      asCashier,
    );
    expect(again.body.code).toBe('cashSessionNotOpen');

    // Historial: el cajero no tiene `cash.view_all_sessions`, pero ve la suya.
    expect((await api.get('/v1/cash-sessions', asCashier)).status).toBe(403);
    expect(
      (await api.get(`/v1/cash-sessions/${sessionId}`, asCashier)).status,
    ).toBe(200);
    const history = await api.get('/v1/cash-sessions', pos.as());
    expect(history.body.data.items[0].id).toBe(sessionId);
  });

  it('does not let a cash out leave the drawer below zero', async () => {
    const pos = await newPos();
    const sessionId = await pos.open(100);
    const tooMuch = await api.post(
      `/v1/cash-sessions/${sessionId}/movements`,
      { id: randomUUID(), type: 'out', amount: 150, reason: 'withdrawal' },
      pos.as(),
    );
    expect(tooMuch.status).toBe(409);
    expect(tooMuch.body.code).toBe('insufficientCash');

    // Dos salidas a la vez no usan el mismo efectivo.
    const withdraw = () =>
      api.post(
        `/v1/cash-sessions/${sessionId}/movements`,
        { id: randomUUID(), type: 'out', amount: 60, reason: 'withdrawal' },
        pos.as(),
      );
    const both = await Promise.all([withdraw(), withdraw()]);
    expect(both.map((r) => r.status).sort()).toEqual([201, 409]);
    expect((await pos.summary(sessionId)).body.data.expectedAmount).toBe(40);

    const wrongReason = await api.post(
      `/v1/cash-sessions/${sessionId}/movements`,
      { id: randomUUID(), type: 'in', amount: 10, reason: 'expense' },
      pos.as(),
    );
    expect(wrongReason.body.code).toBe('invalidCashMovementReason');
  });

  it('records a movement with a photo uploaded first', async () => {
    const pos = await newPos();
    const sessionId = await pos.open(100);
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64',
    );
    const photo = await api.upload(
      '/v1/cash-movements/photos',
      { buffer: png, filename: 'recibo.png', mimeType: 'image/png' },
      pos.as(),
    );
    expect(photo.status).toBe(201);

    const id = randomUUID();
    const body = {
      id,
      type: 'in',
      amount: 50.5,
      reason: 'changeFund',
      description: 'Cambio del banco',
      photoFileId: photo.body.data.id,
    };
    const created = await api.post(
      `/v1/cash-sessions/${sessionId}/movements`,
      body,
      pos.as(),
    );
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      type: 'in',
      amount: 50.5,
      reason: 'changeFund',
    });
    expect(created.body.data.photoUrl).toMatch(/cash_photo/);

    // Reintento: no duplica.
    await api.post(`/v1/cash-sessions/${sessionId}/movements`, body, pos.as());
    const list = await api.get(
      `/v1/cash-sessions/${sessionId}/movements`,
      pos.as(),
    );
    expect(list.body.data).toHaveLength(1);
    expect((await pos.summary(sessionId)).body.data.expectedAmount).toBe(150.5);
  });

  it('blocks deactivating a register or branch with an open session', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const second = await fixtures.addBranch(owner);
    const registerId = await pos.register(second);
    const sessionId = await pos.open(0, second);

    const register = await api.patch(
      `/v1/cash-registers/${registerId}`,
      { isActive: false },
      pos.as(),
    );
    expect(register.status).toBe(409);
    expect(register.body.code).toBe('cashSessionHasPendingWork');
    const branch = await api.patch(
      `/v1/branches/${second}`,
      { isActive: false },
      pos.as(),
    );
    expect(branch.body.code).toBe('cashSessionHasPendingWork');

    // Se opera desde su sucursal.
    const elsewhere = await pos.summary(sessionId);
    expect(elsewhere.status).toBe(403);
    expect(elsewhere.body.code).toBe('branchForbidden');
  });
});
