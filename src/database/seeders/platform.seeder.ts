import { DataSource } from 'typeorm';
import { toBolivianE164 } from '../../common/text/text';
import { envs } from '../../config/envs.config';
import {
  PLATFORM_PERMISSION_DESCRIPTIONS,
  SUPER_ADMIN_ROLE_NAME,
} from '../../platform/platform.constants';
import { ISeeder } from './seeder.interface';

/**
 * Permisos de plataforma, rol "Super Administrador" y el superadmin del
 * celular `SUPERADMIN_PHONE` (se crea el usuario si no existe; entra con
 * Firebase o, en desarrollo, con /auth/dev). Idempotente.
 */
export class PlatformSeeder implements ISeeder {
  constructor(private readonly dataSource: DataSource) {}

  async run(): Promise<void> {
    await this.dataSource.transaction(async (manager) => {
      const permissions = Object.entries(PLATFORM_PERMISSION_DESCRIPTIONS);
      for (const [key, description] of permissions) {
        await manager.query(
          `INSERT INTO super_admin_permissions (key, description) VALUES ($1, $2)
           ON CONFLICT (key) DO UPDATE SET description = EXCLUDED.description`,
          [key, description],
        );
      }

      const [role] = await manager.query<Array<{ id: string }>>(
        `INSERT INTO super_admin_roles (name) VALUES ($1)
         ON CONFLICT (name) DO UPDATE SET updated_at = now()
         RETURNING id`,
        [SUPER_ADMIN_ROLE_NAME],
      );

      await manager.query(
        `INSERT INTO super_admin_role_permissions (role_id, permission_key)
         SELECT $1, key FROM super_admin_permissions
         ON CONFLICT DO NOTHING`,
        [role.id],
      );

      const phone = envs.SUPERADMIN_PHONE
        ? toBolivianE164(envs.SUPERADMIN_PHONE)
        : null;
      if (!phone) {
        console.log('  SUPERADMIN_PHONE not set: no superadmin user created');
        return;
      }

      const [user] = await manager.query<Array<{ id: string }>>(
        `INSERT INTO users (display_name, phone_e164) VALUES ('Superadmin Cumavi', $1)
         ON CONFLICT (phone_e164) WHERE phone_e164 IS NOT NULL
         DO UPDATE SET updated_at = now()
         RETURNING id`,
        [phone],
      );

      await manager.query(
        `INSERT INTO super_admins (user_id, role_id) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET role_id = EXCLUDED.role_id, is_active = true`,
        [user.id, role.id],
      );
      console.log(`  Superadmin: ${phone}`);
    });
  }
}
