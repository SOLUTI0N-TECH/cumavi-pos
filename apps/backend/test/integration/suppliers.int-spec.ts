import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures, OwnerWithBusiness } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

describe('Suppliers (B9)', () => {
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

  const supplier = (
    pos: Pos,
    body: Record<string, unknown> = {},
    token?: string,
  ) =>
    api.post(
      '/v1/suppliers',
      { name: 'Distribuidora Andina', ...body },
      pos.as(undefined, token),
    );

  const receipt = (pos: Pos, body: Record<string, unknown>) =>
    api.post('/v1/stock-movements', { id: randomUUID(), ...body }, pos.as());

  async function setCostMode(owner: OwnerWithBusiness, mode: string) {
    await db.query(
      `UPDATE business_settings SET cost_update_mode = $2 WHERE business_id = $1`,
      [owner.businessId, mode],
    );
  }

  it('creates, edits and finds suppliers', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const id = randomUUID();
    const created = await supplier(pos, {
      id,
      nit: '1234567019',
      contactName: '  Rosa   Quispe ',
      phone: '+591 71234567',
      email: 'Ventas@Andina.BO',
    });
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      id,
      name: 'Distribuidora Andina',
      contactName: 'Rosa Quispe',
      phone: '71234567',
      email: 'ventas@andina.bo',
      isActive: true,
    });

    // Reintentar con el mismo id no duplica.
    const retry = await supplier(pos, { id });
    expect(retry.status).toBe(201);
    expect(retry.body.data.id).toBe(id);

    await supplier(pos, { name: 'Lácteos del Valle' });
    const found = await api.get('/v1/suppliers?q=lacteos', pos.as());
    expect(found.body.data.items.map((s: { name: string }) => s.name)).toEqual([
      'Lácteos del Valle',
    ]);
    const byNit = await api.get('/v1/suppliers?q=1234567', pos.as());
    expect(byNit.body.data.total).toBe(1);

    const edited = await api.patch(
      `/v1/suppliers/${id}`,
      { address: 'Av. Busch 123', phone: null },
      pos.as(),
    );
    expect(edited.status).toBe(200);
    expect(edited.body.data).toMatchObject({
      name: 'Distribuidora Andina',
      address: 'Av. Busch 123',
      phone: null,
      nit: '1234567019',
    });
  });

  it('validates the name, phone and email', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    await supplier(pos);

    const taken = await supplier(pos, { name: 'distribuidora  ANDINA' });
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe('supplierNameTaken');

    const cases: Array<[Record<string, unknown>, string]> = [
      [{ name: 'A' }, 'validationFailed'],
      [{ name: 'Otro', phone: '1234' }, 'invalidMobileNumber'],
      [{ name: 'Otro', email: 'no-es-correo' }, 'validationFailed'],
    ];
    for (const [body, code] of cases) {
      const res = await supplier(pos, body);
      expect(res.status).toBe(422);
      expect(res.body.code).toBe(code);
    }
  });

  it('deactivates instead of deleting (COM-R9)', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const product = await pos.product();
    const { id } = (await supplier(pos)).body.data;

    const off = await api.patch(
      `/v1/suppliers/${id}`,
      { isActive: false },
      pos.as(),
    );
    expect(off.body.data.isActive).toBe(false);

    const active = await api.get('/v1/suppliers', pos.as());
    expect(active.body.data.items).toEqual([]);
    const all = await api.get('/v1/suppliers?includeInactive=true', pos.as());
    expect(all.body.data.items).toHaveLength(1);

    const res = await receipt(pos, {
      kind: 'receipt',
      supplierId: id,
      lines: [{ productId: product.id, quantity: 1 }],
    });
    expect(res.status).toBe(409);
    expect(res.body.code).toBe('supplierInactive');

    const audit = await db.query(
      `SELECT action FROM audit_logs WHERE entity_id = $1 ORDER BY created_at`,
      [id],
    );
    expect(audit.map((r: { action: string }) => r.action)).toEqual([
      'supplier.created',
      'supplier.deactivated',
    ]);
  });

  it('links a goods receipt to the supplier', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const product = await pos.product();
    const { id } = (await supplier(pos)).body.data;
    const batchId = randomUUID();

    const res = await api.post(
      '/v1/stock-movements',
      {
        id: batchId,
        kind: 'receipt',
        supplierId: id,
        supplierName: 'Se ignora',
        lines: [{ productId: product.id, quantity: 3 }],
      },
      pos.as(),
    );
    expect(res.status).toBe(201);
    const [batch] = await db.query(
      `SELECT supplier_id, supplier_name FROM stock_batches WHERE id = $1`,
      [batchId],
    );
    expect(batch).toEqual({
      supplier_id: id,
      supplier_name: 'Distribuidora Andina',
    });

    const other = await fixtures.ownerWithBusiness();
    const foreign = await receipt(new Pos(api, other), {
      kind: 'receipt',
      supplierId: id,
      lines: [
        { productId: (await new Pos(api, other).product()).id, quantity: 1 },
      ],
    });
    expect(foreign.status).toBe(404);
    expect(foreign.body.code).toBe('supplierNotFound');
  });

  it('averages the cost with the stock of every branch', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    await setCostMode(owner, 'average');
    // 10 u a Bs 60 (costo del helper: 60 % de 100).
    const product = await pos.product(100, 10);

    await receipt(pos, {
      kind: 'receipt',
      lines: [
        { productId: product.id, quantity: 5, unitCost: 90 },
        { productId: product.id, quantity: 5, unitCost: 90 },
      ],
    });
    const after = await api.get(`/v1/products/${product.id}`, pos.as());
    // (10 × 60 + 10 × 90) ÷ 20 = 75, aunque llegue en dos líneas.
    expect(after.body.data).toMatchObject({ stock: 20, costPrice: 75 });
  });

  it('checks permissions and the business', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const { id } = (await supplier(pos)).body.data;
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const stock = await fixtures.addMember(owner.businessId, 'stock', [
      owner.mainBranchId,
    ]);

    expect(
      (await api.get('/v1/suppliers', pos.as(undefined, cashier))).status,
    ).toBe(403);
    expect((await supplier(pos, { name: 'Otro' }, cashier)).status).toBe(403);
    // Almacén recibe mercadería y gestiona proveedores.
    expect(
      (await api.get('/v1/suppliers', pos.as(undefined, stock))).status,
    ).toBe(200);
    expect((await supplier(pos, { name: 'Otro' }, stock)).status).toBe(201);

    const other = new Pos(api, await fixtures.ownerWithBusiness());
    const foreign = await api.get(`/v1/suppliers/${id}`, other.as());
    expect(foreign.status).toBe(404);
    expect(foreign.body.code).toBe('supplierNotFound');
  });
});
