import { MigrationInterface, QueryRunner } from 'typeorm';

/**
 * Permiso `audit.view` para los Administradores que ya existen. El catálogo
 * se sincroniza al arrancar, después de las migraciones: aquí se inserta
 * antes para que la llave foránea de `role_permissions` lo encuentre.
 */
export class AuditView1796790000000 implements MigrationInterface {
  name = 'AuditView1796790000000';

  public async up(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `INSERT INTO "permissions" ("key", "module", "scope", "description", "is_sensitive")
       VALUES ('audit.view', 'team', 'business', 'Ver la actividad del negocio', true)
       ON CONFLICT ("key") DO NOTHING`,
    );
    await queryRunner.query(
      `INSERT INTO "role_permissions" ("role_id", "permission_key")
       SELECT "id", 'audit.view' FROM "roles" WHERE "template_key" = 'admin'
       ON CONFLICT DO NOTHING`,
    );
  }

  public async down(queryRunner: QueryRunner): Promise<void> {
    await queryRunner.query(
      `DELETE FROM "permissions" WHERE "key" = 'audit.view'`,
    );
  }
}
