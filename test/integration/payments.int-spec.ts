import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

describe('Payment methods (B4)', () => {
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

  it('lists the registration methods and creates new ones at the end', async () => {
    const pos = new Pos(api, await fixtures.ownerWithBusiness());
    const initial = await api.get('/v1/payment-methods', pos.as());
    expect(initial.body.data.map((m: { type: string }) => m.type)).toEqual([
      'cash',
      'qr',
    ]);

    const created = await api.post(
      '/v1/payment-methods',
      { type: 'other', name: 'Tigo Money', requiresReference: true },
      pos.as(),
    );
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: 'Tigo Money',
      type: 'other',
      isCash: false,
      requiresReference: true,
      sortOrder: 2,
    });

    const transfer = await api.post(
      '/v1/payment-methods',
      { type: 'bankTransfer', name: 'Banco Unión', details: 'Cta. 100-200' },
      pos.as(),
    );
    expect(transfer.body.data.type).toBe('bankTransfer');

    const repeated = await api.post(
      '/v1/payment-methods',
      { type: 'other', name: 'TIGO money' },
      pos.as(),
    );
    expect(repeated.status).toBe(409);
    expect(repeated.body.code).toBe('paymentMethodNameTaken');

    // El efectivo no se crea (hay exactamente uno).
    const cash = await api.post(
      '/v1/payment-methods',
      { type: 'cash', name: 'Caja chica' },
      pos.as(),
    );
    expect(cash.status).toBe(422);
  });

  it('keeps at least one active method', async () => {
    const pos = new Pos(api, await fixtures.ownerWithBusiness());
    const { cash, qr } = await pos.methods();
    const off = await api.patch(
      `/v1/payment-methods/${qr.id}`,
      { isActive: false },
      pos.as(),
    );
    expect(off.status).toBe(200);
    expect(off.body.data.isActive).toBe(false);

    const last = await api.patch(
      `/v1/payment-methods/${cash.id}`,
      { isActive: false },
      pos.as(),
    );
    expect(last.status).toBe(409);
    expect(last.body.code).toBe('paymentMethodRequired');

    const active = await api.get('/v1/payment-methods', pos.as());
    expect(active.body.data).toHaveLength(1);
    const all = await api.get(
      '/v1/payment-methods?includeInactive=true',
      pos.as(),
    );
    expect(all.body.data).toHaveLength(2);
  });

  it('reorders and only managers can change methods', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const { cash, qr } = await pos.methods();

    const reorder = await api.put(
      '/v1/payment-methods/order',
      { ids: [qr.id, cash.id] },
      pos.as(),
    );
    expect(reorder.status).toBe(204);
    const list = await api.get('/v1/payment-methods', pos.as());
    expect(list.body.data[0].id).toBe(qr.id);

    const incomplete = await api.put(
      '/v1/payment-methods/order',
      { ids: [qr.id] },
      pos.as(),
    );
    expect(incomplete.status).toBe(422);

    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const asCashier = pos.as(owner.mainBranchId, cashier);
    expect((await api.get('/v1/payment-methods', asCashier)).status).toBe(200);
    const denied = await api.post(
      '/v1/payment-methods',
      { type: 'card', name: 'Tarjeta' },
      asCashier,
    );
    expect(denied.status).toBe(403);
  });

  it('uploads the QR image', async () => {
    const pos = new Pos(api, await fixtures.ownerWithBusiness());
    const { qr } = await pos.methods();
    const png = Buffer.from(
      'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNkYAAAAAYAAjCB0C8AAAAASUVORK5CYII=',
      'base64',
    );
    const res = await api.upload(
      `/v1/payment-methods/${qr.id}/qr`,
      { buffer: png, filename: 'qr.png', mimeType: 'image/png' },
      pos.as(),
    );
    expect(res.status).toBe(201);
    expect(res.body.data.qrUrl).toMatch(/payment_qr/);
  });
});
