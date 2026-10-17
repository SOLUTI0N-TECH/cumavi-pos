import { normalizeText } from '@/panel/features/catalog/domain/codes';
import {
  ALL_PERMISSIONS,
  moduleOf,
  type Permission,
  PERMISSION_MODULES,
  type PermissionModule,
} from '@/panel/features/session/domain/permission-catalog';

// `/v1/roles` (docs/modulos/roles.md §7): read in N1, created and edited in N8.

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

export interface RoleInput {
  name: string;
  description: string | null;
  permissionKeys: string[];
}

export interface RolesRepository {
  list(): Promise<Role[]>;
  create(input: RoleInput): Promise<Role>;
  update(id: string, patch: Partial<RoleInput>): Promise<Role>;
  /** ROL-R4 and ROL-R5: not while it has members, never a template. */
  remove(id: string): Promise<void>;
}

export type RoleProblem = 'roleNameInvalid' | 'roleNameTaken' | 'rolePermissionsRequired';

/** Name of 2–40 characters, unique ignoring case and accents, and at least one permission. */
export function roleProblem(roles: readonly Pick<Role, 'id' | 'name'>[], input: RoleInput, exceptId?: string): RoleProblem | null {
  const name = input.name.trim();
  if (name.length < 2 || name.length > 40) return 'roleNameInvalid';
  if (roles.some((role) => role.id !== exceptId && normalizeText(role.name) === normalizeText(name))) return 'roleNameTaken';
  if (input.permissionKeys.length === 0) return 'rolePermissionsRequired';
  return null;
}

/** ROL-R4, ROL-R5: why a role cannot be deleted, if it cannot. */
export function deleteBlocker(role: Pick<Role, 'isSystem' | 'memberCount'>): 'systemRoleCannotBeDeleted' | 'roleInUse' | null {
  if (role.isSystem) return 'systemRoleCannotBeDeleted';
  return role.memberCount > 0 ? 'roleInUse' : null;
}

/** Permissions in the catalog order, without unknown keys. */
export function sortPermissions(keys: Iterable<string>): Permission[] {
  const set = new Set(keys);
  return ALL_PERMISSIONS.filter((permission) => set.has(permission));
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
