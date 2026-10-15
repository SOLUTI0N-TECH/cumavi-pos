'use client';

import {
  type ApiClient,
  type Membership,
  type MembershipBranch,
  type MembershipBusiness,
  withContext,
} from '@cumavi-pos/api-client';
import { createContext, type ReactNode, useContext, useMemo } from 'react';

import type { Permission } from '@/panel/features/session/domain/permission-catalog';
import { can, findMembership, resolveActiveBranch } from '@/panel/features/session/domain/permissions';
import { useSession, useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { useBranchStore } from '../state/branch-store';
import { AccessScreen } from './access-screen';

interface ActiveBusinessValue {
  membership: Membership;
  business: MembershipBusiness;
  /** Branches this member may use. */
  branches: MembershipBranch[];
  branch: MembershipBranch | null;
  selectBranch: (branchId: string) => void;
  /** Permission check against the active branch. */
  can: (permission: Permission) => boolean;
  /** API client that sends this business and branch on every call. */
  api: ApiClient;
}

const ActiveBusinessContext = createContext<ActiveBusinessValue | null>(null);

/** Business of `/panel/<slug>`: membership, active branch, permissions and API. */
export function ActiveBusinessProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const { memberships } = useSignedInSession();
  const { api } = useSession();
  const membership = findMembership(memberships, slug);
  const remembered = useBranchStore((state) =>
    membership ? state.selected[membership.business.id] : undefined,
  );
  const select = useBranchStore((state) => state.select);

  const value = useMemo<ActiveBusinessValue | null>(() => {
    if (!membership) return null;
    const branch = resolveActiveBranch(membership, remembered);
    return {
      membership,
      business: membership.business,
      branches: membership.branches,
      branch,
      selectBranch: (branchId) => select(membership.business.id, branchId),
      can: (permission) => can(membership, permission, branch?.id),
      api: withContext(api, { businessId: membership.business.id, branchId: branch?.id ?? null }),
    };
  }, [membership, remembered, select, api]);

  if (!value) return <AccessScreen kind="notMember" />;
  // A suspended business cuts every member's access (NEG-R5, PLA-R2).
  if (value.business.status !== 'active') return <AccessScreen kind="suspended" />;

  return <ActiveBusinessContext.Provider value={value}>{children}</ActiveBusinessContext.Provider>;
}

export function useActiveBusiness(): ActiveBusinessValue {
  const context = useContext(ActiveBusinessContext);
  if (!context) throw new Error('useActiveBusiness must be used inside /panel/<slug>');
  return context;
}
