import { NestFastifyApplication } from '@nestjs/platform-fastify';
import { randomUUID } from 'crypto';
import { DataSource } from 'typeorm';
import { Api, randomEmail, registerBody, TEST_PASSWORD } from '../setup/api';
import { createTestApp } from '../setup/test-app';

describe('Identity and business (B1)', () => {
  let app: NestFastifyApplication;
  let api: Api;
  let db: DataSource;

  beforeAll(async () => {
    app = await createTestApp();
    api = new Api(app);
    db = app.get(DataSource);
  });

  afterAll(async () => {
    await app.close();
  });

  /** Dueño con un negocio recién registrado. */
  async function ownerWithBusiness(overrides: Record<string, unknown> = {}) {
    const session = await api.register();
    const res = await api.post('/v1/businesses', registerBody(overrides), {
      token: session.accessToken,
    });
    expect(res.status).toBe(201);
    const { business, membership } = res.body.data;
    return {
      token: session.accessToken,
      userId: session.user.id,
      businessId: business.id as string,
      mainBranchId: membership.branches[0].id as string,
    };
  }

  /** Agrega un miembro con una plantilla de rol y sus sucursales. */
  async function addMember(
    businessId: string,
    templateKey: string,
    branchIds: string[],
  ) {
    const session = await api.register();
    const [role] = await db.query(
      `SELECT id FROM roles WHERE business_id = $1 AND template_key = $2`,
      [businessId, templateKey],
    );
    const [membership] = await db.query(
      `INSERT INTO memberships (business_id, user_id, role_id) VALUES ($1, $2, $3) RETURNING id`,
      [businessId, session.user.id, role.id],
    );
    for (const branchId of branchIds) {
      await db.query(
        `INSERT INTO membership_branches (membership_id, branch_id) VALUES ($1, $2)`,
        [membership.id, branchId],
      );
    }
    return session.accessToken;
  }

  /** Usuario nuevo con un rol de superadmin que solo tiene `permission`. */
  async function superAdmin(permission: string) {
    const admin = await api.register();
    await db.query(
      `INSERT INTO super_admin_permissions (key) VALUES ($1) ON CONFLICT DO NOTHING`,
      [permission],
    );
    const [role] = await db.query(
      `INSERT INTO super_admin_roles (name) VALUES ('Test admin ' || gen_random_uuid()) RETURNING id`,
    );
    await db.query(
      `INSERT INTO super_admin_role_permissions (role_id, permission_key) VALUES ($1, $2)`,
      [role.id, permission],
    );
    await db.query(
      `INSERT INTO super_admins (user_id, role_id) VALUES ($1, $2)`,
      [admin.user.id, role.id],
    );
    return admin;
  }

  describe('auth', () => {
    it('registers an account without memberships', async () => {
      const email = randomEmail();
      const res = await api.post('/v1/auth/register', {
        displayName: '  Ana   Quispe ',
        email: `  ${email.toUpperCase()} `,
        password: TEST_PASSWORD,
        phone: '76543210',
      });
      expect(res.status).toBe(201);
      expect(res.body.data.accessToken).toEqual(expect.any(String));
      expect(res.body.data.memberships).toEqual([]);
      expect(res.body.data.user).toMatchObject({
        displayName: 'Ana Quispe',
        email,
        phone: '76543210',
        mustChangePassword: false,
      });
      expect(res.body.data.user.passwordHash).toBeUndefined();

      const [row] = await db.query(
        `SELECT password_hash FROM users WHERE email = $1`,
        [email],
      );
      expect(row.password_hash).toMatch(/^scrypt\$/);
    });

    it('rejects a repeated email regardless of case', async () => {
      const email = randomEmail();
      await api.register(email);
      const res = await api.post('/v1/auth/register', {
        displayName: 'Otra Persona',
        email: email.toUpperCase(),
        password: TEST_PASSWORD,
      });
      expect(res.status).toBe(409);
      expect(res.body.code).toBe('emailTaken');
    });

    it('validates name, email and password on register', async () => {
      const base = {
        displayName: 'Ana Quispe',
        email: randomEmail(),
        password: TEST_PASSWORD,
      };
      const cases: Array<[Record<string, string>, string]> = [
        [{ displayName: 'Ana' }, 'fullNameRequired'],
        [{ email: 'no-es-correo' }, 'invalidEmail'],
        [{ password: 'Ab1' }, 'passwordTooShort'],
        [{ password: 'solamenteletras' }, 'weakPassword'],
        [{ phone: '1234' }, 'invalidMobileNumber'],
      ];
      for (const [patch, code] of cases) {
        const res = await api.post('/v1/auth/register', { ...base, ...patch });
        expect({ patch, code: res.body.code }).toEqual({ patch, code });
        expect(res.status).toBe(422);
      }
    });

    it('logs in with email and password', async () => {
      const email = randomEmail();
      await api.register(email);
      const res = await api.login(email.toUpperCase());
      expect(res.status).toBe(200);
      expect(res.body.data!.user.email).toBe(email);
      const me = await api.get('/v1/me', { token: res.body.data!.accessToken });
      expect(me.status).toBe(200);
    });

    it('answers the same for a wrong password and an unknown email', async () => {
      const email = randomEmail();
      await api.register(email);
      const wrong = await api.login(email, 'Incorrecta1');
      const unknown = await api.login(randomEmail());
      expect([wrong.status, unknown.status]).toEqual([401, 401]);
      expect(wrong.body.code).toBe('invalidCredentials');
      expect(unknown.body.code).toBe('invalidCredentials');
    });

    it('locks the account after 5 failed attempts', async () => {
      const email = randomEmail();
      await api.register(email);
      for (let i = 0; i < 4; i++) {
        expect((await api.login(email, 'Incorrecta1')).body.code).toBe(
          'invalidCredentials',
        );
      }
      const fifth = await api.login(email, 'Incorrecta1');
      expect(fifth.status).toBe(423);
      expect(fifth.body.code).toBe('accountLocked');
      expect(fifth.body.details.retryAfterSeconds).toBeGreaterThan(0);

      // Bloqueada: ni la contraseña correcta entra.
      const correct = await api.login(email);
      expect(correct.status).toBe(423);

      // Vencido el bloqueo vuelve a entrar y el contador empieza de cero.
      await db.query(
        `UPDATE users SET locked_until = now() - interval '1 second' WHERE email = $1`,
        [email],
      );
      expect((await api.login(email)).status).toBe(200);
      const [row] = await db.query(
        `SELECT failed_login_attempts, locked_until FROM users WHERE email = $1`,
        [email],
      );
      expect(row).toEqual({ failed_login_attempts: 0, locked_until: null });
    });

    it('changing the password ends every other session', async () => {
      const email = randomEmail();
      const first = await api.register(email);
      const other = (await api.login(email)).body.data!;

      const wrong = await api.put(
        '/v1/me/password',
        { currentPassword: 'Incorrecta1', newPassword: 'Nueva12345' },
        { token: first.accessToken },
      );
      expect(wrong.status).toBe(422);
      expect(wrong.body.code).toBe('currentPasswordInvalid');

      // El cambio invalida los access tokens emitidos antes (iat en segundos).
      await new Promise((resolve) => setTimeout(resolve, 1100));
      const changed = await api.put(
        '/v1/me/password',
        { currentPassword: TEST_PASSWORD, newPassword: 'Nueva12345' },
        { token: first.accessToken },
      );
      expect(changed.status).toBe(200);
      const fresh = changed.body.data;

      expect((await api.login(email)).body.code).toBe('invalidCredentials');
      expect((await api.login(email, 'Nueva12345')).status).toBe(200);

      const otherRefresh = await api.post('/v1/auth/refresh', {
        refreshToken: other.refreshToken,
      });
      expect(otherRefresh.status).toBe(401);
      const otherAccess = await api.get('/v1/me', {
        token: other.accessToken,
      });
      expect(otherAccess.status).toBe(401);

      expect(
        (await api.get('/v1/me', { token: fresh.accessToken })).status,
      ).toBe(200);
      const freshRefresh = await api.post('/v1/auth/refresh', {
        refreshToken: fresh.refreshToken,
      });
      expect(freshRefresh.status).toBe(200);
    });

    it('requires a token on private routes', async () => {
      const res = await api.get('/v1/me');
      expect(res.status).toBe(401);
      expect(res.body.code).toBe('unauthenticated');
    });

    it('rotates refresh tokens and revokes the session on reuse', async () => {
      const session = await api.register();
      const first = await api.post('/v1/auth/refresh', {
        refreshToken: session.refreshToken,
      });
      expect(first.status).toBe(200);
      const rotated = first.body.data.refreshToken as string;
      expect(rotated).not.toBe(session.refreshToken);

      const reused = await api.post('/v1/auth/refresh', {
        refreshToken: session.refreshToken,
      });
      expect(reused.status).toBe(401);
      expect(reused.body.code).toBe('refreshTokenReused');

      // Toda la familia quedó revocada, también el token nuevo.
      const afterReuse = await api.post('/v1/auth/refresh', {
        refreshToken: rotated,
      });
      expect(afterReuse.status).toBe(401);
      expect(afterReuse.body.code).toBe('refreshTokenInvalid');
    });

    it('sign-out revokes the refresh token', async () => {
      const session = await api.register();
      const out = await api.post('/v1/auth/sign-out', undefined, {
        token: session.accessToken,
      });
      expect(out.status).toBe(204);
      const res = await api.post('/v1/auth/refresh', {
        refreshToken: session.refreshToken,
      });
      expect(res.status).toBe(401);
    });
  });

  describe('business registration', () => {
    it('creates everything the business needs in one go (NEG-R3)', async () => {
      const { token, businessId } = await ownerWithBusiness();

      const counts = await db.query(
        `SELECT
           (SELECT COUNT(*) FROM branches WHERE business_id = $1 AND is_default AND code = 'C1')::int AS branches,
           (SELECT COUNT(*) FROM cash_registers WHERE business_id = $1)::int AS registers,
           (SELECT array_agg(type ORDER BY sort_order) FROM payment_methods WHERE business_id = $1) AS methods,
           (SELECT COUNT(*) FROM categories WHERE business_id = $1)::int AS categories,
           (SELECT COUNT(*) FROM roles WHERE business_id = $1)::int AS roles,
           (SELECT COUNT(*) FROM memberships WHERE business_id = $1 AND is_owner)::int AS owners,
           (SELECT COUNT(*) FROM business_settings WHERE business_id = $1)::int AS settings`,
        [businessId],
      );
      expect(counts[0]).toEqual({
        branches: 1,
        registers: 1,
        methods: ['cash', 'qr'],
        categories: 2,
        roles: 4,
        owners: 1,
        settings: 1,
      });

      const memberships = await api.get('/v1/me/memberships', { token });
      expect(memberships.body.data[0]).toMatchObject({
        isOwner: true,
        business: { id: businessId, slug: 'ferreteria-el-clavo' },
        role: { templateKey: 'admin' },
      });
    });

    it('gives each business a unique slug', async () => {
      const a = await ownerWithBusiness({ name: 'Veterinaria Patitas' });
      const b = await ownerWithBusiness({ name: 'Veterinaria Patitas' });
      const slugs = await db.query(
        `SELECT slug FROM businesses WHERE id = ANY($1) ORDER BY created_at`,
        [[a.businessId, b.businessId]],
      );
      expect(slugs.map((s: { slug: string }) => s.slug)).toEqual([
        'veterinaria-patitas',
        'veterinaria-patitas-2',
      ]);
    });

    it.each([
      [{ name: 'ab' }, 'businessNameTooShort'],
      [{ taxId: '12' }, 'invalidTaxId'],
      [{ categoryNames: [] }, 'salesCategoryRequired'],
      [{ categoryNames: ['X'] }, 'categoryNameInvalid'],
      [{ paymentMethods: [] }, 'paymentMethodRequired'],
      [{ unknownField: true }, 'validationFailed'],
    ])('validates %j → %s', async (overrides, code) => {
      const session = await api.register();
      const res = await api.post('/v1/businesses', registerBody(overrides), {
        token: session.accessToken,
      });
      expect(res.status).toBe(422);
      expect(res.body.code).toBe(code);
    });

    it('leaves nothing behind when a step fails', async () => {
      const session = await api.register();
      const before = await db.query(
        `SELECT COUNT(*)::int AS n FROM businesses`,
      );
      const res = await api.post(
        '/v1/businesses',
        registerBody({ logoFileId: randomUUID() }),
        { token: session.accessToken },
      );
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('fileNotFound');
      const after = await db.query(`SELECT COUNT(*)::int AS n FROM businesses`);
      expect(after[0].n).toBe(before[0].n);
    });

    it('is idempotent by Idempotency-Key and by client id', async () => {
      const session = await api.register();
      const key = randomUUID();
      const body = registerBody({ id: randomUUID() });
      const first = await api.post('/v1/businesses', body, {
        token: session.accessToken,
        idempotencyKey: key,
      });
      const replay = await api.post('/v1/businesses', body, {
        token: session.accessToken,
        idempotencyKey: key,
      });
      const sameId = await api.post('/v1/businesses', body, {
        token: session.accessToken,
      });
      expect(replay.body.data.business.id).toBe(first.body.data.business.id);
      expect(sameId.body.data.business.id).toBe(first.body.data.business.id);

      const owned = await db.query(
        `SELECT COUNT(*)::int AS n FROM businesses WHERE owner_user_id = $1`,
        [session.user.id],
      );
      expect(owned[0].n).toBe(1);
    });
  });

  describe('tenancy and permissions', () => {
    it('needs x-business-id on business routes', async () => {
      const { token } = await ownerWithBusiness();
      const res = await api.get('/v1/business', { token });
      expect(res.status).toBe(404);
      expect(res.body.code).toBe('businessNotFound');
    });

    it('rejects users that are not members', async () => {
      const { businessId } = await ownerWithBusiness();
      const stranger = await api.register();
      const res = await api.get('/v1/business', {
        token: stranger.accessToken,
        businessId,
      });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('notAMember');
    });

    it('enforces permissions on the server', async () => {
      const { businessId, mainBranchId } = await ownerWithBusiness();
      const cashier = await addMember(businessId, 'cashier', [mainBranchId]);

      const create = await api.post(
        '/v1/branches',
        { name: 'Equipetrol' },
        { token: cashier, businessId },
      );
      expect(create.status).toBe(403);
      expect(create.body).toMatchObject({
        code: 'permissionDenied',
        details: { permission: 'branch.manage' },
      });

      const roles = await api.get('/v1/roles', { token: cashier, businessId });
      expect(roles.status).toBe(403);

      const business = await api.get('/v1/business', {
        token: cashier,
        businessId,
      });
      expect(business.status).toBe(200);
    });

    it('limits members to their branches', async () => {
      const owner = await ownerWithBusiness();
      const second = await api.post(
        '/v1/branches',
        { name: 'Equipetrol' },
        { token: owner.token, businessId: owner.businessId },
      );
      const cashier = await addMember(owner.businessId, 'cashier', [
        owner.mainBranchId,
      ]);

      const allowed = await api.get('/v1/branches/current', {
        token: cashier,
        businessId: owner.businessId,
        branchId: owner.mainBranchId,
      });
      expect(allowed.status).toBe(200);

      const forbidden = await api.get('/v1/branches/current', {
        token: cashier,
        businessId: owner.businessId,
        branchId: second.body.data.id,
      });
      expect(forbidden.status).toBe(403);
      expect(forbidden.body.code).toBe('branchForbidden');

      const missing = await api.get('/v1/branches/current', {
        token: cashier,
        businessId: owner.businessId,
      });
      expect(missing.body.code).toBe('branchRequired');

      const list = await api.get('/v1/branches', {
        token: cashier,
        businessId: owner.businessId,
      });
      expect(list.body.data.map((b: { id: string }) => b.id)).toEqual([
        owner.mainBranchId,
      ]);
    });
  });

  describe('branches', () => {
    it('keeps one active default branch (SUC-R1)', async () => {
      const { token, businessId, mainBranchId } = await ownerWithBusiness();
      const ctx = { token, businessId };

      const deactivateDefault = await api.patch(
        `/v1/branches/${mainBranchId}`,
        { isActive: false },
        ctx,
      );
      expect(deactivateDefault.body.code).toBe('defaultBranchRequired');

      const second = await api.post(
        '/v1/branches',
        { name: 'Equipetrol' },
        ctx,
      );
      expect(second.body.data).toMatchObject({
        code: 'C2',
        isDefault: false,
        cashRegisters: [{ name: 'Caja 1', isActive: true }],
      });

      const makeDefault = await api.patch(
        `/v1/branches/${second.body.data.id}`,
        { isDefault: true },
        ctx,
      );
      expect(makeDefault.body.data.isDefault).toBe(true);

      const old = await api.patch(
        `/v1/branches/${mainBranchId}`,
        { isActive: false },
        ctx,
      );
      expect(old.body.data).toMatchObject({
        isActive: false,
        isDefault: false,
      });

      const duplicate = await api.post(
        '/v1/branches',
        { name: 'equipetrol' },
        ctx,
      );
      expect(duplicate.status).toBe(409);
      expect(duplicate.body.code).toBe('branchNameTaken');
    });

    it('validates opening hours', async () => {
      const { token, businessId, mainBranchId } = await ownerWithBusiness();
      const url = `/v1/branches/${mainBranchId}/opening-hours`;

      const overlap = await api.put(
        url,
        {
          hours: [
            { weekday: 1, opens: '09:00', closes: '13:00' },
            { weekday: 1, opens: '12:00', closes: '18:00' },
          ],
        },
        { token, businessId },
      );
      expect(overlap.body.code).toBe('invalidOpeningHours');

      const ok = await api.put(
        url,
        {
          hours: [
            { weekday: 1, opens: '15:00', closes: '20:00' },
            { weekday: 1, opens: '09:00', closes: '13:00' },
          ],
        },
        { token, businessId },
      );
      expect(ok.body.data.openingHours).toEqual([
        { weekday: 1, opens: '09:00', closes: '13:00' },
        { weekday: 1, opens: '15:00', closes: '20:00' },
      ]);
    });
  });

  describe('platform', () => {
    it('suspends a business and cuts its members off (NEG-R5)', async () => {
      const owner = await ownerWithBusiness();
      const admin = await superAdmin('platform.businesses.manage');

      // Primer acceso: el contexto queda en cache.
      const before = await api.get('/v1/business', {
        token: owner.token,
        businessId: owner.businessId,
      });
      expect(before.status).toBe(200);

      const notAdmin = await api.post(
        `/v1/admin/businesses/${owner.businessId}/suspend`,
        { reason: 'Falta de pago' },
        { token: owner.token },
      );
      expect(notAdmin.status).toBe(403);

      const suspended = await api.post(
        `/v1/admin/businesses/${owner.businessId}/suspend`,
        { reason: 'Falta de pago' },
        { token: admin.accessToken },
      );
      expect(suspended.body.data.status).toBe('suspended');

      const after = await api.get('/v1/business', {
        token: owner.token,
        businessId: owner.businessId,
      });
      expect(after.status).toBe(403);
      expect(after.body.code).toBe('businessSuspended');
    });

    it('resets a forgotten password to a temporary one', async () => {
      const email = randomEmail();
      const user = await api.register(email);
      const admin = await superAdmin('platform.users.manage');

      const notAdmin = await api.post(
        `/v1/admin/users/${user.user.id}/reset-password`,
        undefined,
        { token: user.accessToken },
      );
      expect(notAdmin.status).toBe(403);

      await new Promise((resolve) => setTimeout(resolve, 1100));
      const reset = await api.post(
        `/v1/admin/users/${user.user.id}/reset-password`,
        undefined,
        { token: admin.accessToken },
      );
      expect(reset.status).toBe(200);
      const temporary = reset.body.data.temporaryPassword as string;
      expect(temporary).toHaveLength(10);

      // Sus sesiones anteriores quedan cerradas.
      expect(
        (await api.get('/v1/me', { token: user.accessToken })).status,
      ).toBe(401);
      expect(
        (
          await api.post('/v1/auth/refresh', {
            refreshToken: user.refreshToken,
          })
        ).status,
      ).toBe(401);

      expect((await api.login(email)).body.code).toBe('invalidCredentials');
      const login = await api.login(email, temporary);
      expect(login.status).toBe(200);
      expect(login.body.data!.user.mustChangePassword).toBe(true);

      const changed = await api.put(
        '/v1/me/password',
        { currentPassword: temporary, newPassword: 'Propia2024' },
        { token: login.body.data!.accessToken },
      );
      expect(changed.body.data.user.mustChangePassword).toBe(false);

      const [audit] = await db.query(
        `SELECT user_id FROM audit_logs WHERE action = 'auth.password_reset' AND entity_id = $1`,
        [user.user.id],
      );
      expect(audit.user_id).toBe(admin.user.id);
    });
  });
});
