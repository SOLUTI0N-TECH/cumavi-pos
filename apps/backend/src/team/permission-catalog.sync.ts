import { EntityManager } from 'typeorm';
import { PERMISSION_CATALOG } from './permission-catalog';

/**
 * Inserta o actualiza el catálogo de permisos en la tabla `permissions`.
 * Idempotente. No borra permisos que ya no estén en el código (puede haber
 * roles que los usen); se avisa en el log.
 */
export async function syncPermissionCatalog(
  manager: EntityManager,
): Promise<{ upserted: number; orphaned: string[] }> {
  const keys = PERMISSION_CATALOG.map((perm) => perm.key);
  const values = PERMISSION_CATALOG.flatMap((perm) => [
    perm.key,
    perm.module,
    perm.scope,
    perm.description,
    perm.sensitive ?? false,
  ]);
  const placeholders = PERMISSION_CATALOG.map(
    (_, i) =>
      `($${i * 5 + 1}, $${i * 5 + 2}, $${i * 5 + 3}, $${i * 5 + 4}, $${i * 5 + 5})`,
  ).join(', ');

  await manager.query(
    `INSERT INTO permissions (key, module, scope, description, is_sensitive)
     VALUES ${placeholders}
     ON CONFLICT (key) DO UPDATE SET
       module = EXCLUDED.module,
       scope = EXCLUDED.scope,
       description = EXCLUDED.description,
       is_sensitive = EXCLUDED.is_sensitive`,
    values,
  );

  const rows: Array<{ key: string }> = await manager.query(
    `SELECT key FROM permissions WHERE NOT (key = ANY($1))`,
    [keys],
  );
  return { upserted: keys.length, orphaned: rows.map((row) => row.key) };
}
