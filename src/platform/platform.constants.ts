/** Permisos del equipo de Cumavi (separados de los de negocio). */
export const PLATFORM_PERMISSIONS = {
  BUSINESSES_VIEW: 'platform.businesses.view',
  BUSINESSES_MANAGE: 'platform.businesses.manage',
  USERS_VIEW: 'platform.users.view',
  USERS_MANAGE: 'platform.users.manage',
  SUPERADMINS_MANAGE: 'platform.superadmins.manage',
} as const;

export type PlatformPermission =
  (typeof PLATFORM_PERMISSIONS)[keyof typeof PLATFORM_PERMISSIONS];

export const PLATFORM_PERMISSION_DESCRIPTIONS: Record<
  PlatformPermission,
  string
> = {
  'platform.businesses.view': 'Ver negocios',
  'platform.businesses.manage': 'Suspender y reactivar negocios',
  'platform.users.view': 'Ver usuarios',
  'platform.users.manage': 'Activar, desactivar y resetear contraseñas',
  'platform.superadmins.manage': 'Gestionar superadmins',
};

export const SUPER_ADMIN_ROLE_NAME = 'Super Administrador';
