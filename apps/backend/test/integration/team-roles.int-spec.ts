import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api } from '../setup/api';
import { Fixtures } from '../setup/fixtures';
import { Pos } from '../setup/pos';
import { createTestApp } from '../setup/test-app';

interface RoleBody {
  id: string;
  name: string;
  templateKey: string | null;
  isSystem: boolean;
  permissions: string[];
  memberCount: number;
}

describe('Roles CRUD (B8)', () => {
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

  async function roles(pos: Pos): Promise<RoleBody[]> {
    const res = await api.get('/v1/roles', pos.as());
    return res.body.data as RoleBody[];
  }

  it('creates, edits and deletes a custom role', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const id = randomUUID();
    const body = {
      id,
      name: '  Vendedor senior ',
      description: 'Vende y anula',
      permissionKeys: ['sale.create', 'sale.cancel', 'sale.create'],
    };

    const created = await api.post('/v1/roles', body, pos.as());
    expect(created.status).toBe(201);
    expect(created.body.data).toMatchObject({
      id,
      name: 'Vendedor senior',
      templateKey: null,
      isSystem: false,
      permissions: ['sale.cancel', 'sale.create'],
      memberCount: 0,
    });
    // Reintento con el mismo id: mismo rol, sin duplicar.
    const retried = await api.post('/v1/roles', body, pos.as());
    expect(retried.body.data.id).toBe(id);
    expect(await roles(pos)).toHaveLength(5);

    const edited = await api.patch(
      `/v1/roles/${id}`,
      { name: 'Vendedor', permissionKeys: ['sale.create', 'sale.discount'] },
      pos.as(),
    );
    expect(edited.status).toBe(200);
    expect(edited.body.data).toMatchObject({
      name: 'Vendedor',
      description: 'Vende y anula',
      permissions: ['sale.create', 'sale.discount'],
    });

    const [audit] = await db.query(
      `SELECT data FROM audit_logs WHERE entity_id = $1 AND action = 'role.updated'`,
      [id],
    );
    expect(audit.data).toMatchObject({
      added: ['sale.discount'],
      removed: ['sale.cancel'],
      previousName: 'Vendedor senior',
    });

    const removed = await api.delete(`/v1/roles/${id}`, pos.as());
    expect(removed.status).toBe(204);
    expect(await roles(pos)).toHaveLength(4);
  });

  it('validates names, keys, templates and members in use', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const all = await roles(pos);
    const cashier = all.find((r) => r.templateKey === 'cashier')!;

    const taken = await api.post(
      '/v1/roles',
      { name: 'CAJERO / Vendedor', permissionKeys: ['sale.create'] },
      pos.as(),
    );
    expect(taken.status).toBe(409);
    expect(taken.body.code).toBe('roleNameTaken');

    const unknown = await api.post(
      '/v1/roles',
      { name: 'Raro', permissionKeys: ['sale.create', 'sale.fly'] },
      pos.as(),
    );
    expect(unknown.status).toBe(422);
    expect(unknown.body.code).toBe('unknownPermission');

    const empty = await api.post(
      '/v1/roles',
      { name: 'Vacío', permissionKeys: [] },
      pos.as(),
    );
    expect(empty.status).toBe(422);

    const system = await api.delete(`/v1/roles/${cashier.id}`, pos.as());
    expect(system.status).toBe(409);
    expect(system.body.code).toBe('systemRoleCannotBeDeleted');

    // Plantilla editable (ROL-R5).
    const renamed = await api.patch(
      `/v1/roles/${cashier.id}`,
      { name: 'Cajero' },
      pos.as(),
    );
    expect(renamed.body.data).toMatchObject({ name: 'Cajero', isSystem: true });

    // Rol en uso (ROL-R4).
    const custom = await api.post(
      '/v1/roles',
      { name: 'Turno noche', permissionKeys: ['sale.create'] },
      pos.as(),
    );
    const roleId = custom.body.data.id as string;
    await fixtures.addMember(owner.businessId, 'cashier', [owner.mainBranchId]);
    const [membership] = await db.query(
      `SELECT id FROM memberships WHERE business_id = $1 AND NOT is_owner`,
      [owner.businessId],
    );
    await api.patch(`/v1/members/${membership.id}`, { roleId }, pos.as());
    const inUse = await api.delete(`/v1/roles/${roleId}`, pos.as());
    expect(inUse.status).toBe(409);
    expect(inUse.body.code).toBe('roleInUse');
    expect(inUse.body.details).toMatchObject({ memberCount: 1 });

    // Un miembro quitado no bloquea el borrado: pasa al rol Cajero.
    await api.delete(`/v1/members/${membership.id}`, pos.as());
    const deleted = await api.delete(`/v1/roles/${roleId}`, pos.as());
    expect(deleted.status).toBe(204);
    const [moved] = await db.query(
      `SELECT role_id FROM memberships WHERE id = $1`,
      [membership.id],
    );
    expect(moved.role_id).toBe(cashier.id);

    const missing = await api.patch(
      `/v1/roles/${randomUUID()}`,
      { name: 'Nada' },
      pos.as(),
    );
    expect(missing.status).toBe(404);
    expect(missing.body.code).toBe('roleNotFound');
  });

  it('requires role.manage and applies permission changes at once', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const pos = new Pos(api, owner);
    const managerToken = await fixtures.addMember(
      owner.businessId,
      'branch_manager',
      [owner.mainBranchId],
    );
    const asManager = pos.as(owner.mainBranchId, managerToken);

    const denied = await api.post(
      '/v1/roles',
      { name: 'Otro', permissionKeys: ['sale.create'] },
      asManager,
    );
    expect(denied.status).toBe(403);
    expect(denied.body.code).toBe('permissionDenied');

    // El encargado ve el equipo (y queda en cache).
    expect((await api.get('/v1/members', asManager)).status).toBe(200);

    const manager = (await roles(pos)).find(
      (r) => r.templateKey === 'branch_manager',
    )!;
    await api.patch(
      `/v1/roles/${manager.id}`,
      {
        permissionKeys: manager.permissions.filter((k) => k !== 'member.view'),
      },
      pos.as(),
    );
    const after = await api.get('/v1/members', asManager);
    expect(after.status).toBe(403);
  });
});
