import type { AuthUser } from '@cumavi-pos/api-client';

/**
 * Platform permissions (docs/paneles/panel-plataforma.md §5). They are
 * separate from the businesses' permissions and only open `/v1/admin/*`.
 */
export const PLATFORM_PERMISSIONS = [
  'platform.businesses.view',
  'platform.businesses.manage',
  'platform.businesses.create',
  'platform.users.view',
  'platform.users.manage',
  'platform.superadmins.manage',
  'platform.metrics.view',
  'platform.audit.view',
  'platform.plans.manage',
  'platform.subscriptions.view',
  'platform.subscriptions.manage',
] as const;

export type PlatformPermission = (typeof PLATFORM_PERMISSIONS)[number];

/** Platform permissions the backend knows today (`platform.constants.ts`). */
export const BACKEND_PLATFORM_PERMISSIONS: readonly PlatformPermission[] = [
  'platform.businesses.view',
  'platform.businesses.manage',
  'platform.users.view',
  'platform.users.manage',
  'platform.superadmins.manage',
];

/** `GET /v1/admin/me` (backend request BP1). */
export interface SuperAdmin {
  role: { id: string; name: string };
  permissions: string[];
}

export interface AdminSession {
  accessToken: string;
  user: AuthUser;
  admin: SuperAdmin;
}

export function canAdmin(admin: SuperAdmin, permission: PlatformPermission): boolean {
  return admin.permissions.includes(permission);
}

/** At least one of the permissions; an empty list means every superadmin. */
export function canAnyAdmin(admin: SuperAdmin, permissions: readonly PlatformPermission[]): boolean {
  return permissions.length === 0 || permissions.some((permission) => canAdmin(admin, permission));
}

/**
 * A superadmin while the backend has no `GET /v1/admin/me` (BP1): its only
 * role, "Super Administrador", has every platform permission it knows.
 */
export const BACKEND_SUPERADMIN: SuperAdmin = {
  role: { id: 'super-administrador', name: 'Super Administrador' },
  permissions: [...BACKEND_PLATFORM_PERMISSIONS],
};

/** Code used when a valid account is not part of the Cumavi team. */
export const NOT_SUPERADMIN = 'notSuperadmin';
