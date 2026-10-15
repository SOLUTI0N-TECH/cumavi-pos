import type { Membership, MembershipBranch } from '@cumavi-pos/api-client';

import { isBranchScoped, type Permission } from './permission-catalog';

/** Whether the member may use a branch: the owner and "all branches" members always may. */
export function canUseBranch(membership: Membership, branchId: string): boolean {
  if (membership.isOwner || membership.allBranches) return true;
  return membership.branches.some((branch) => branch.id === branchId);
}

/**
 * Whether the member has a permission (ROL-R3: the owner has all of them). A
 * branch-scoped permission also needs the branch to be one the member may use.
 */
export function can(membership: Membership, permission: Permission, branchId?: string | null): boolean {
  if (membership.isOwner) return true;
  if (!membership.permissions.includes(permission)) return false;
  if (!branchId || !isBranchScoped(permission)) return true;
  return canUseBranch(membership, branchId);
}

/** At least one of the permissions; an empty list means "any member". */
export function canAny(
  membership: Membership,
  permissions: readonly Permission[],
  branchId?: string | null,
): boolean {
  return permissions.length === 0 || permissions.some((permission) => can(membership, permission, branchId));
}

/** Branches of a list the member may use (owner and "all branches" members: every one). */
export function usableBranches(membership: Membership, branches: readonly MembershipBranch[]): MembershipBranch[] {
  return branches.filter((branch) => canUseBranch(membership, branch.id));
}

/** Branch to work in: the remembered one if still in the list, else the first one. */
export function resolveActiveBranch(
  branches: readonly MembershipBranch[],
  rememberedId: string | null | undefined,
): MembershipBranch | null {
  return branches.find((branch) => branch.id === rememberedId) ?? branches[0] ?? null;
}

export function findMembership(memberships: readonly Membership[], slug: string): Membership | null {
  return memberships.find((membership) => membership.business.slug === slug) ?? null;
}
