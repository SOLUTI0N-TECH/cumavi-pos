import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

interface AuditBody {
  id: string;
  action: string;
  entity: string;
  entityId: string | null;
  data: Record<string, unknown> | null;
  user: { id: string; name: string } | null;
  createdAt: string;
}

describe('Audit log (B8)', () => {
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

  async function logs(pos: Pos, query = '') {
    const res = await api.get(`/v1/audit-logs${query}`, pos.as());
    expect(res.status).toBe(200);
    return res.body.data as { items: AuditBody[]; nextCursor: string | null };
  }

  it('lists what happened in the business, newest first, with who did it', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);

    const roleId = randomUUID();
    await api.post(
      '/v1/roles',
      { id: roleId, name: 'Turno noche', permissionKeys: ['sale.create'] },
      pos.as(),
    );
    const customerId = randomUUID();
    await api.post(
      '/v1/customers',
      { id: customerId, name: 'María Flores', phone: '71234567' },
      pos.as(),
    );
    expect(
      (await api.delete(`/v1/customers/${customerId}`, pos.as())).status,
    ).toBe(204);
    const north = await fixtures.addBranch(owner);
    await api.patch(`/v1/branches/${north}`, { isDefault: true }, pos.as());

    const page = await logs(pos);
    const actions = page.items.map((item) => item.action);
    expect(actions.slice(0, 3)).toEqual([
      'branch.default_changed',
      'customer.deleted',
      'role.created',
    ]);
    expect(actions).toContain('business.created');
    expect(page.items[1]).toMatchObject({
      entity: 'customer',
      entityId: customerId,
      data: { name: 'María Flores' },
      user: { id: owner.userId, name: 'Usuario Prueba' },
    });
    expect(page.items[1]).not.toHaveProperty('ip');

    // Filtro por acción exacta o por recurso.
    const customers = await logs(pos, '?action=customer.*');
    expect(customers.items.map((item) => item.action)).toEqual([
      'customer.deleted',
    ]);
    const some = await logs(pos, '?action=role.created,branch.default_changed');
    expect(some.items).toHaveLength(2);
    expect(
      (await api.get('/v1/audit-logs?action=drop table', pos.as())).status,
    ).toBe(422);

    // Paginación por cursor sin repetir ni saltar.
    const first = await logs(pos, '?limit=2');
    expect(first.items).toHaveLength(2);
    expect(first.nextCursor).toBeTruthy();
    const second = await logs(
      pos,
      `?limit=2&cursor=${encodeURIComponent(first.nextCursor!)}`,
    );
    expect(second.items[0].id).toBe(page.items[2].id);
  });

  it('is only for whoever has audit.view, and only for their business', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const other = new Pos(api, await fixtures.ownerWithBusiness());
    await api.post(
      '/v1/roles',
      { id: randomUUID(), name: 'Solo mío', permissionKeys: ['sale.create'] },
      pos.as(),
    );

    const cashierToken = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const cashier = await api.get(
      '/v1/audit-logs',
      pos.as(owner.mainBranchId, cashierToken),
    );
    expect(cashier.status).toBe(403);
    const managerToken = await fixtures.addMember(
      owner.businessId,
      'branch_manager',
      [owner.mainBranchId],
    );
    expect(
      (
        await api.get(
          '/v1/audit-logs',
          pos.as(owner.mainBranchId, managerToken),
        )
      ).status,
    ).toBe(403);

    const theirs = await logs(other);
    expect(theirs.items.map((item) => item.action)).not.toContain(
      'role.created',
    );
  });

  it('records a reused refresh token, without a business', async () => {
    const session = await api.register();
    const refreshed = await api.post('/v1/auth/refresh', {
      refreshToken: session.refreshToken,
    });
    expect(refreshed.status).toBe(200);
    const reused = await api.post('/v1/auth/refresh', {
      refreshToken: session.refreshToken,
    });
    expect(reused.status).toBe(401);

    const [row] = await db.query(
      `SELECT business_id FROM audit_logs
        WHERE user_id = $1 AND action = 'auth.refresh_reused'`,
      [session.user.id],
    );
    expect(row).toEqual({ business_id: null });
  });

  it('gives audit.view to the administrators that already existed', async () => {
    const [missing] = await db.query(
      `SELECT COUNT(*)::int AS count FROM roles r
        WHERE r.template_key = 'admin' AND NOT EXISTS (
          SELECT 1 FROM role_permissions rp
           WHERE rp.role_id = r.id AND rp.permission_key = 'audit.view')`,
    );
    expect(missing.count).toBe(0);
  });
});
