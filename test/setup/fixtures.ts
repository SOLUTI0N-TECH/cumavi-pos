import { DataSource } from 'typeorm';
import { Api, registerBody } from './api';

export interface OwnerWithBusiness {
  token: string;
  userId: string;
  businessId: string;
  mainBranchId: string;
}

/** Datos de prueba que varios specs necesitan (negocios, miembros, admins). */
export class Fixtures {
  constructor(
    private readonly api: Api,
    private readonly db: DataSource,
  ) {}

  /** Dueño con un negocio recién registrado. */
  async ownerWithBusiness(
    overrides: Record<string, unknown> = {},
  ): Promise<OwnerWithBusiness> {
    const session = await this.api.register();
    const res = await this.api.post('/v1/businesses', registerBody(overrides), {
      token: session.accessToken,
    });
    if (res.status !== 201) {
      throw new Error(
        `business registration failed: ${JSON.stringify(res.body)}`,
      );
    }
    const { business, membership } = res.body.data;
    return {
      token: session.accessToken,
      userId: session.user.id,
      businessId: business.id as string,
      mainBranchId: membership.branches[0].id as string,
    };
  }

  /** Agrega un miembro con una plantilla de rol y sus sucursales. */
  async addMember(
    businessId: string,
    templateKey: string,
    branchIds: string[],
  ): Promise<string> {
    const session = await this.api.register();
    const [role] = await this.db.query(
      `SELECT id FROM roles WHERE business_id = $1 AND template_key = $2`,
      [businessId, templateKey],
    );
    const [membership] = await this.db.query(
      `INSERT INTO memberships (business_id, user_id, role_id) VALUES ($1, $2, $3) RETURNING id`,
      [businessId, session.user.id, role.id],
    );
    for (const branchId of branchIds) {
      await this.db.query(
        `INSERT INTO membership_branches (membership_id, branch_id) VALUES ($1, $2)`,
        [membership.id, branchId],
      );
    }
    return session.accessToken;
  }

  /** Usuario nuevo con un rol de superadmin que solo tiene `permission`. */
  async superAdmin(permission: string) {
    const admin = await this.api.register();
    await this.db.query(
      `INSERT INTO super_admin_permissions (key) VALUES ($1) ON CONFLICT DO NOTHING`,
      [permission],
    );
    const [role] = await this.db.query(
      `INSERT INTO super_admin_roles (name) VALUES ('Test admin ' || gen_random_uuid()) RETURNING id`,
    );
    await this.db.query(
      `INSERT INTO super_admin_role_permissions (role_id, permission_key) VALUES ($1, $2)`,
      [role.id, permission],
    );
    await this.db.query(
      `INSERT INTO super_admins (user_id, role_id) VALUES ($1, $2)`,
      [admin.user.id, role.id],
    );
    return admin;
  }

  /** Segunda sucursal del negocio (como dueño). */
  async addBranch(owner: OwnerWithBusiness, name = 'Sucursal Norte') {
    const res = await this.api.post(
      '/v1/branches',
      { name, department: 'santa_cruz', city: 'Santa Cruz de la Sierra' },
      { token: owner.token, businessId: owner.businessId },
    );
    if (res.status !== 201) {
      throw new Error(`branch creation failed: ${JSON.stringify(res.body)}`);
    }
    return res.body.data.id as string;
  }
}
