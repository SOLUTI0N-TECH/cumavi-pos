import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api, randomEmail, TEST_PASSWORD } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

describe('Team (B8 mínimo) and customers (B6)', () => {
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

  async function roleId(pos: Pos, templateKey: string) {
    const roles = await api.get('/v1/roles', pos.as());
    return roles.body.data.find(
      (r: { templateKey: string }) => r.templateKey === templateKey,
    ).id as string;
  }

  it('creates an employee account with a temporary password', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const email = randomEmail();
    const created = await api.post(
      '/v1/members',
      {
        displayName: 'Ana Choque',
        email,
        roleId: await roleId(pos, 'cashier'),
        allBranches: false,
        branchIds: [owner.mainBranchId],
      },
      pos.as(),
    );
    expect(created.status).toBe(201);
    const { member, temporaryPassword } = created.body.data;
    expect(temporaryPassword).toMatch(/^.{10}$/);
    expect(member).toMatchObject({
      email,
      status: 'active',
      isOwner: false,
      role: { templateKey: 'cashier' },
      branches: [{ id: owner.mainBranchId }],
    });

    const login = await api.login(email, temporaryPassword);
    expect(login.status).toBe(200);
    expect(login.body.data!.user.mustChangePassword).toBe(true);
    expect(login.body.data!.memberships[0].business.id).toBe(owner.businessId);

    const list = await api.get('/v1/members', pos.as());
    expect(list.body.data).toHaveLength(2);
    expect(list.body.data[0].isOwner).toBe(true);

    // Mismo correo otra vez → ya está en el equipo.
    const again = await api.post(
      '/v1/members',
      {
        displayName: 'Ana Choque',
        email,
        roleId: await roleId(pos, 'cashier'),
        allBranches: true,
      },
      pos.as(),
    );
    expect(again.status).toBe(409);
    expect(again.body.code).toBe('businessAlreadyRegistered');
  });

  it('adds an existing account without touching its password', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const email = randomEmail();
    await api.register(email, TEST_PASSWORD, 'Luis Quispe');

    const created = await api.post(
      '/v1/members',
      {
        displayName: 'Otro Nombre',
        email,
        roleId: await roleId(pos, 'branch_manager'),
        allBranches: true,
      },
      pos.as(),
    );
    expect(created.status).toBe(201);
    expect(created.body.data.temporaryPassword).toBeNull();
    expect(created.body.data.member.displayName).toBe('Luis Quispe');
    expect((await api.login(email)).status).toBe(200);

    // Trabaja también en otro negocio: el dueño no puede resetearlo.
    const other = await fixtures.ownerWithBusiness();
    const otherPos = new Pos(api, other);
    await api.post(
      '/v1/members',
      {
        displayName: 'Luis Quispe',
        email,
        roleId: await roleId(otherPos, 'cashier'),
        allBranches: true,
      },
      otherPos.as(),
    );
    const reset = await api.post(
      `/v1/members/${created.body.data.member.id}/reset-password`,
      {},
      pos.as(),
    );
    expect(reset.status).toBe(403);
    expect(reset.body.code).toBe('memberInOtherBusiness');
  });

  it('suspends, resets and protects the owner', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const email = randomEmail();
    const created = await api.post(
      '/v1/members',
      {
        displayName: 'Jorge Rojas',
        email,
        password: 'Inicial123',
        roleId: await roleId(pos, 'stock'),
        allBranches: true,
      },
      pos.as(),
    );
    expect(created.body.data.temporaryPassword).toBeNull();
    const memberId = created.body.data.member.id as string;
    const session = (await api.login(email, 'Inicial123')).body.data!;
    const asMember = {
      token: session.accessToken,
      businessId: owner.businessId,
    };
    expect((await api.get('/v1/business', asMember)).status).toBe(200);

    const suspended = await api.patch(
      `/v1/members/${memberId}`,
      { status: 'suspended' },
      pos.as(),
    );
    expect(suspended.body.data.status).toBe('suspended');
    const blocked = await api.get('/v1/business', asMember);
    expect(blocked.status).toBe(403);
    expect(blocked.body.code).toBe('notAMember');

    await api.patch(`/v1/members/${memberId}`, { status: 'active' }, pos.as());
    const reset = await api.post(
      `/v1/members/${memberId}/reset-password`,
      {},
      pos.as(),
    );
    expect(reset.status).toBe(200);
    expect((await api.login(email, 'Inicial123')).status).toBe(401);
    expect(
      (await api.login(email, reset.body.data.temporaryPassword)).status,
    ).toBe(200);

    const members = await api.get('/v1/members', pos.as());
    const ownerMember = members.body.data.find(
      (m: { isOwner: boolean }) => m.isOwner,
    );
    const removeOwner = await api.delete(
      `/v1/members/${ownerMember.id}`,
      pos.as(),
    );
    expect(removeOwner.body.code).toBe('lastOwnerCannotLeave');

    expect((await api.delete(`/v1/members/${memberId}`, pos.as())).status).toBe(
      204,
    );
    expect((await api.get('/v1/members', pos.as())).body.data).toHaveLength(1);

    // Un cajero no puede dar de alta.
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const denied = await api.post(
      '/v1/members',
      {
        displayName: 'Alguien Más',
        email: randomEmail(),
        roleId: await roleId(pos, 'cashier'),
        allBranches: true,
      },
      { token: cashier, businessId: owner.businessId },
    );
    expect(denied.status).toBe(403);
  });

  it('manages customers and links them to sales', async () => {
    const pos = new Pos(api, await fixtures.ownerWithBusiness());
    const id = randomUUID();
    const body = {
      id,
      name: 'María Flores',
      phone: '71234567',
      docNumber: '1234567',
    };
    const created = await api.post('/v1/customers', body, pos.as());
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      name: 'María Flores',
      phone: '71234567',
      source: 'pos',
      totals: { purchases: 0, spent: 0 },
    });
    // Reintento: mismo cliente.
    expect((await api.post('/v1/customers', body, pos.as())).status).toBe(201);

    const taken = await api.post(
      '/v1/customers',
      { name: 'Otra Persona', phone: '+591 71234567' },
      pos.as(),
    );
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe('customerPhoneTaken');

    const search = await api.get('/v1/customers?q=maria', pos.as());
    expect(search.body.data.items.map((c: { id: string }) => c.id)).toEqual([
      id,
    ]);
    expect(
      (await api.get('/v1/customers?q=1234', pos.as())).body.data.total,
    ).toBe(1);

    const { cash } = await pos.methods();
    const product = await pos.product(80, 5);
    const sessionId = await pos.open(0);
    const sale = await pos.sell({
      cashSessionId: sessionId,
      customerId: id,
      lines: [{ productId: product.id, quantity: 2 }],
      payments: [{ paymentMethodId: cash.id, amount: 160 }],
    });
    expect(sale.status).toBe(201);
    expect(sale.body.data.customerId).toBe(id);
    expect(sale.body.data.customer).toEqual({
      id,
      name: 'María Flores',
      phone: '71234567',
      docType: null,
      docNumber: '1234567',
      invoiceName: null,
    });

    const detail = await api.get(`/v1/customers/${id}`, pos.as());
    expect(detail.body.data.totals).toMatchObject({ purchases: 1, spent: 160 });

    const unknown = await pos.sell({
      cashSessionId: sessionId,
      customerId: randomUUID(),
      lines: [{ productId: product.id, quantity: 1 }],
      payments: [{ paymentMethodId: cash.id, amount: 80 }],
    });
    expect(unknown.body.code).toBe('customerNotFound');

    // Historial del cliente (todas las sucursales, más recientes primero).
    const history = await api.get(`/v1/customers/${id}/sales`, pos.as());
    expect(history.status).toBe(200);
    expect(history.body.data.items.map((s: { id: string }) => s.id)).toEqual([
      sale.body.data.id,
    ]);
    expect(
      (await api.get(`/v1/customers/${randomUUID()}/sales`, pos.as())).body
        .code,
    ).toBe('customerNotFound');

    // Borrado lógico: la venta conserva el cliente (CLI-R3).
    expect((await api.delete(`/v1/customers/${id}`, pos.as())).status).toBe(
      204,
    );
    const kept = await api.get(`/v1/sales/${sale.body.data.id}`, pos.as());
    expect(kept.body.data.customer).toMatchObject({ id, name: 'María Flores' });
  });

  it('hides the purchase history without sale.view_all', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const customer = await api.post(
      '/v1/customers',
      { name: 'Luis Mamani' },
      pos.as(),
    );
    const cashier = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const denied = await api.get(
      `/v1/customers/${customer.body.data.id}/sales`,
      pos.as(owner.mainBranchId, cashier),
    );
    expect(denied.status).toBe(403);
  });
});
