import { DataSource } from 'typeorm';
import { PasswordService } from '../../auth/password.service';
import { normalizeEmail } from '../../common/text/text';
import { envs } from '../../config/envs.config';
import {
  PLATFORM_PERMISSION_DESCRIPTIONS,
  SUPER_ADMIN_ROLE_NAME,
} from '../../platform/platform.constants';
import { ISeeder } from './seeder.interface';

/**
 * Permisos de plataforma, rol "Super Administrador" y el superadmin del
 * correo `SUPERADMIN_EMAIL`. Si el usuario no existe se crea con
 * `SUPERADMIN_PASSWORD` como contraseña temporal (debe cambiarla al entrar);
 * si existe, su contraseña no se toca. Idempotente.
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

      const email = envs.SUPERADMIN_EMAIL
        ? normalizeEmail(envs.SUPERADMIN_EMAIL)
        : null;
      if (!email || !envs.SUPERADMIN_PASSWORD) {
        console.log(
          '  SUPERADMIN_EMAIL/SUPERADMIN_PASSWORD not set: no superadmin user created',
        );
        return;
      }

      const passwordHash = await new PasswordService().hash(
        envs.SUPERADMIN_PASSWORD,
      );
      const [user] = await manager.query<Array<{ id: string }>>(
        `INSERT INTO users (display_name, email, password_hash, must_change_password)
         VALUES ('Superadmin Cumavi', $1, $2, true)
         ON CONFLICT ON CONSTRAINT "UQ_users_email"
         DO UPDATE SET updated_at = now()
         RETURNING id`,
        [email, passwordHash],
      );

      await manager.query(
        `INSERT INTO super_admins (user_id, role_id) VALUES ($1, $2)
         ON CONFLICT (user_id) DO UPDATE SET role_id = EXCLUDED.role_id, is_active = true`,
        [user.id, role.id],
      );
      console.log(`  Superadmin: ${email}`);
    });
  }
}
