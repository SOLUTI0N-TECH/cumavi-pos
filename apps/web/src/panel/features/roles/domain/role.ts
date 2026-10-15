import {
  ALL_PERMISSIONS,
  moduleOf,
  type Permission,
  PERMISSION_MODULES,
  type PermissionModule,
} from '@/panel/features/session/domain/permission-catalog';

// `GET /v1/roles` (docs/modulos/roles.md §7). Read-only in N1; editing comes with N8.

export type RoleTemplate = 'admin' | 'branch_manager' | 'cashier' | 'stock';

export interface Role {
  id: string;
  name: string;
  description: string | null;
  /** Template it was copied from; null for roles the business created. */
  templateKey: RoleTemplate | null;
  /** System roles can be edited but not deleted (ROL-R5). */
  isSystem: boolean;
  permissionKeys: string[];
  memberCount: number;
}

export interface RolesRepository {
  list(): Promise<Role[]>;
}

export interface PermissionGroup {
  module: PermissionModule;
  permissions: Permission[];
}

/** Every permission of the catalog, grouped by module for the matrix. */
export function permissionGroups(): PermissionGroup[] {
  return PERMISSION_MODULES.map((module) => ({
    module,
    permissions: ALL_PERMISSIONS.filter((permission) => moduleOf(permission) === module),
  }));
}
