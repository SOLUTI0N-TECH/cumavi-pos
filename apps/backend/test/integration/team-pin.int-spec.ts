import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { DataSource } from 'typeorm';
import { Api, TEST_PASSWORD } from '../setup/api';
import { Fixtures, OwnerWithBusiness } from '../setup/fixtures';
import { createTestApp } from '../setup/test-app';

describe('PIN quick switch (B8, USR-R6)', () => {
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

  const as = (owner: OwnerWithBusiness, token: string, branchId?: string) => ({
    token,
    businessId: owner.businessId,
    branchId: branchId ?? owner.mainBranchId,
  });

  async function membershipOf(businessId: string, token: string) {
    const res = await api.get('/v1/me/memberships', { token });
    return res.body.data.find(
      (m: { business: { id: string } }) => m.business.id === businessId,
    ) as { id: string; hasPin: boolean };
  }

  async function setPin(token: string, membershipId: string, pin: string) {
    return api.put(
      `/v1/me/memberships/${membershipId}/pin`,
      { pin, currentPassword: TEST_PASSWORD },
      { token },
    );
  }

  /** Dueño y cajero con PIN, y una sesión del dueño con refresh. */
  async function shop() {
    const owner = await fixtures.ownerWithBusiness();
    const ownerMembership = await membershipOf(owner.businessId, owner.token);
    await setPin(owner.token, ownerMembership.id, '2580');
    const cashierToken = await fixtures.addMember(owner.businessId, 'cashier', [
      owner.mainBranchId,
    ]);
    const cashier = await membershipOf(owner.businessId, cashierToken);
    await setPin(cashierToken, cashier.id, '1357');
    const [user] = await db.query(`SELECT email FROM users WHERE id = $1`, [
      owner.userId,
    ]);
    const phone = (await api.login(user.email as string)).body.data!;
    return { owner, ownerMembership, cashierToken, cashier, phone };
  }

  it('sets a PIN only with the password and not a simple one', async () => {
    const owner = await fixtures.ownerWithBusiness();
    const membership = await membershipOf(owner.businessId, owner.token);
    expect(membership.hasPin).toBe(false);
    const path = `/v1/me/memberships/${membership.id}/pin`;

    const wrong = await api.put(
      path,
      { pin: '2580', currentPassword: 'otra-cosa1' },
      { token: owner.token },
    );
    expect(wrong.status).toBe(422);
    expect(wrong.body.code).toBe('currentPasswordInvalid');

    const simple = await setPin(owner.token, membership.id, '1234');
    expect(simple.status).toBe(422);
    expect(simple.body.code).toBe('weakPin');

    const ok = await setPin(owner.token, membership.id, '2580');
    expect(ok.status).toBe(204);
    expect((await membershipOf(owner.businessId, owner.token)).hasPin).toBe(
      true,
    );
    const members = await api.get('/v1/members', as(owner, owner.token));
    expect(members.body.data[0].hasPin).toBe(true);
    const [row] = await db.query(
      `SELECT pin_hash FROM memberships WHERE id = $1`,
      [membership.id],
    );
    expect(row.pin_hash).toMatch(/^scrypt\$/);
  });

  it('lists who has a PIN in this branch, even to a cashier', async () => {
    const { owner, cashierToken, cashier } = await shop();
    // Sin PIN: no aparece.
    await fixtures.addMember(owner.businessId, 'stock', [owner.mainBranchId]);
    // Con PIN pero en otra sucursal: no aparece en la principal.
    const north = await fixtures.addBranch(owner);
    const farToken = await fixtures.addMember(owner.businessId, 'cashier', [
      north,
    ]);
    const far = await membershipOf(owner.businessId, farToken);
    await setPin(farToken, far.id, '4826');

    const here = await api.get(
      '/v1/auth/pin-switch/users',
      as(owner, cashierToken),
    );
    expect(here.status).toBe(200);
    expect(
      here.body.data.map((u: { membershipId: string }) => u.membershipId),
    ).toHaveLength(2);
    expect(here.body.data).toContainEqual(
      expect.objectContaining({
        membershipId: cashier.id,
        isCurrent: true,
        roleName: 'Cajero / Vendedor',
      }),
    );
    expect(JSON.stringify(here.body.data)).not.toContain('@');

    const there = await api.get(
      '/v1/auth/pin-switch/users',
      as(owner, cashierToken, north),
    );
    expect(
      there.body.data.map((u: { membershipId: string }) => u.membershipId),
    ).toContain(far.id);
  });

  it('switches to the PIN owner and closes the previous session', async () => {
    const { owner, cashier, phone } = await shop();

    const switched = await api.post(
      '/v1/auth/pin-switch',
      { membershipId: cashier.id, pin: '1357' },
      as(owner, phone.accessToken),
    );
    expect(switched.status).toBe(200);
    const session = switched.body.data;
    expect(session.user.id).not.toBe(owner.userId);
    expect(session.memberships[0]).toMatchObject({
      id: cashier.id,
      role: { templateKey: 'cashier' },
    });

    // La sesión anterior del celular ya no refresca.
    const old = await api.post('/v1/auth/refresh', {
      refreshToken: phone.refreshToken,
    });
    expect(old.status).toBe(401);
    // La nueva trabaja con los permisos del cajero.
    const team = await api.get('/v1/members', as(owner, session.accessToken));
    expect(team.status).toBe(403);

    const [audit] = await db.query(
      `SELECT user_id, data FROM audit_logs WHERE action = 'auth.pin_switch' AND entity_id = $1`,
      [cashier.id],
    );
    expect(audit.data).toEqual({ fromUserId: owner.userId });
  });

  it('locks the PIN after 5 wrong tries', async () => {
    const { owner, cashier } = await shop();
    const tryPin = (pin: string) =>
      api.post(
        '/v1/auth/pin-switch',
        { membershipId: cashier.id, pin },
        as(owner, owner.token),
      );

    for (const left of [4, 3, 2, 1]) {
      const wrong = await tryPin('9999');
      expect(wrong.status).toBe(422);
      expect(wrong.body.code).toBe('invalidPin');
      expect(wrong.body.details).toEqual({ attemptsLeft: left });
    }
    const fifth = await tryPin('9999');
    expect(fifth.status).toBe(423);
    expect(fifth.body.code).toBe('pinLocked');
    expect(fifth.body.details.retryAfterSeconds).toBeGreaterThan(0);
    // Bloqueado: ni el PIN correcto entra.
    expect((await tryPin('1357')).body.code).toBe('pinLocked');

    const [locked] = await db.query(
      `SELECT count(*)::int AS n FROM audit_logs WHERE action = 'auth.pin_locked' AND entity_id = $1`,
      [cashier.id],
    );
    expect(locked.n).toBe(1);
  });

  it('works only inside the same business and for active members', async () => {
    const { owner, ownerMembership, cashier } = await shop();
    const other = await fixtures.ownerWithBusiness();

    // Otro negocio: su sesión no sirve para tomar esta membresía.
    const foreign = await api.post(
      '/v1/auth/pin-switch',
      { membershipId: ownerMembership.id, pin: '2580' },
      { token: other.token, businessId: owner.businessId },
    );
    expect(foreign.status).toBe(403);
    const crossed = await api.post(
      '/v1/auth/pin-switch',
      { membershipId: ownerMembership.id, pin: '2580' },
      as(other, other.token),
    );
    expect(crossed.status).toBe(404);
    expect(crossed.body.code).toBe('pinUserNotFound');

    // Suspendido: deja de aparecer.
    await api.patch(
      `/v1/members/${cashier.id}`,
      { status: 'suspended' },
      as(owner, owner.token),
    );
    const list = await api.get(
      '/v1/auth/pin-switch/users',
      as(owner, owner.token),
    );
    expect(
      list.body.data.map((u: { membershipId: string }) => u.membershipId),
    ).toEqual([ownerMembership.id]);

    // El encargado borra el PIN olvidado.
    await api.patch(
      `/v1/members/${cashier.id}`,
      { status: 'active' },
      as(owner, owner.token),
    );
    const cleared = await api.delete(
      `/v1/members/${cashier.id}/pin`,
      as(owner, owner.token),
    );
    expect(cleared.status).toBe(204);
    const member = await api.get(
      `/v1/members/${cashier.id}`,
      as(owner, owner.token),
    );
    expect(member.body.data.hasPin).toBe(false);
  });
});
