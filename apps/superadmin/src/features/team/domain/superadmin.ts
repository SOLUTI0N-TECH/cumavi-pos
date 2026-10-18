import { PLATFORM_PERMISSIONS, type PlatformPermission } from '@/features/session/domain/admin-session';

// The Cumavi team (docs/paneles/panel-plataforma.md §4.6, `super_admin_roles`
// and `super_admin_permissions`): who can enter the superadmin and with
// which platform role. Managed with `platform.superadmins.manage`.

export interface PlatformRole {
  id: string;
  name: string;
  description: string;
  permissions: PlatformPermission[];
  memberCount: number;
}

export interface TeamMember {
  /** User id of the account. */
  userId: string;
  name: string;
  phone: string | null;
  email: string | null;
  role: { id: string; name: string };
  isActive: boolean;
  addedAt: string;
  addedBy: string | null;
  lastLoginAt: string | null;
}

export interface AddMemberInput {
  /** Bolivian mobile (8 digits) or the email of an existing account. */
  identifier: string;
  roleId: string;
}

export interface TeamRepository {
  listMembers(): Promise<TeamMember[]>;
  listRoles(): Promise<PlatformRole[]>;
  /** `userNotFound`, `accountInactive`, `alreadySuperadmin`. */
  addMember(input: AddMemberInput): Promise<TeamMember>;
  /** TEAM-R2: never the last platform administrator (`lastPlatformAdmin`). */
  changeRole(userId: string, roleId: string): Promise<TeamMember>;
  removeMember(userId: string): Promise<void>;
}

/** Permission that makes a role a platform administrator (it can manage the team). */
export const ADMIN_PERMISSION: PlatformPermission = 'platform.superadmins.manage';

export function isAdminRole(role: Pick<PlatformRole, 'permissions'>): boolean {
  return role.permissions.includes(ADMIN_PERMISSION);
}

/**
 * TEAM-R1 and TEAM-R2 (proposed): nobody changes or removes themselves, and
 * the team always keeps one active platform administrator.
 */
export function teamChangeProblem(
  members: readonly TeamMember[],
  roles: readonly PlatformRole[],
  change: { userId: string; actorId: string; roleId?: string },
): 'cannotChangeSelf' | 'lastPlatformAdmin' | null {
  if (change.userId === change.actorId) return 'cannotChangeSelf';
  const adminRoles = new Set(roles.filter(isAdminRole).map((role) => role.id));
  const target = members.find((member) => member.userId === change.userId);
  if (!target || !adminRoles.has(target.role.id)) return null;
  if (change.roleId && adminRoles.has(change.roleId)) return null;
  const admins = members.filter((member) => member.isActive && adminRoles.has(member.role.id));
  return admins.length <= 1 ? 'lastPlatformAdmin' : null;
}

/** `76543210` → `+59176543210`; emails are lowercased; anything else is null. */
export function normalizeIdentifier(text: string): { phone: string } | { email: string } | null {
  const value = text.trim();
  const digits = value.replace(/[\s-]/g, '').replace(/^\+?591/, '');
  if (/^[67]\d{7}$/.test(digits)) return { phone: `+591${digits}` };
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value)) return { email: value.toLowerCase() };
  return null;
}

/** Permissions in the order of the catalog, for the roles matrix. */
export function sortedPermissions(): readonly PlatformPermission[] {
  return PLATFORM_PERMISSIONS;
}
