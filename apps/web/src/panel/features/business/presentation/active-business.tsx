'use client';

import {
  type ApiClient,
  type Membership,
  type MembershipBranch,
  type MembershipBusiness,
  withContext,
} from '@cumavi-pos/api-client';
import { useQuery } from '@tanstack/react-query';
import { usePathname, useRouter } from 'next/navigation';
import { createContext, type ReactNode, useContext, useEffect, useMemo } from 'react';

import { branchesRepository } from '@/panel/features/branches/data';
import type { Permission } from '@/panel/features/session/domain/permission-catalog';
import {
  can,
  findMembership,
  resolveActiveBranch,
  usableBranches,
} from '@/panel/features/session/domain/permissions';
import { useSession, useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { useBranchStore } from '../state/branch-store';
import { AccessScreen } from './access-screen';

interface ActiveBusinessValue {
  membership: Membership;
  business: MembershipBusiness;
  /** Active branches this member may use (SUC-R4: inactive ones are not offered). */
  branches: MembershipBranch[];
  branch: MembershipBranch | null;
  selectBranch: (branchId: string) => void;
  /** Permission check against the active branch. */
  can: (permission: Permission) => boolean;
  /** Permission check against a given branch (e.g. its cash registers); null skips the branch check. */
  canIn: (permission: Permission, branchId: string | null) => boolean;
  /** API client that sends this business and the active branch. */
  api: ApiClient;
}

const ActiveBusinessContext = createContext<ActiveBusinessValue | null>(null);

/** Business of `/panel/<slug>`: membership, active branch, permissions and API. */
export function ActiveBusinessProvider({ slug, children }: { slug: string; children: ReactNode }) {
  const { memberships } = useSignedInSession();
  const { api, slugAliases } = useSession();
  const router = useRouter();
  const pathname = usePathname();
  // A slug renamed in this session still finds its business (then the URL is fixed below).
  const membership =
    findMembership(memberships, slug) ??
    memberships.find((candidate) => candidate.business.id === slugAliases[slug]) ??
    null;
  const canonicalSlug = membership?.business.slug;

  useEffect(() => {
    if (canonicalSlug && canonicalSlug !== slug) {
      router.replace(pathname.replace(`/panel/${slug}/`, `/panel/${canonicalSlug}/`));
    }
  }, [canonicalSlug, slug, pathname, router]);
  const businessId = membership?.business.id ?? '';
  const usable = membership?.business.status === 'active';

  const businessApi = useMemo(() => withContext(api, { businessId }), [api, businessId]);
  // Live list, so a branch created or deactivated in Configuración shows up here.
  const branchList = useQuery({
    queryKey: panelKeys.branches(businessId),
    queryFn: () => branchesRepository(businessApi, businessId).list(),
    enabled: usable,
  });

  const remembered = useBranchStore((state) => (businessId ? state.selected[businessId] : undefined));
  const select = useBranchStore((state) => state.select);

  const value = useMemo<ActiveBusinessValue | null>(() => {
    if (!membership) return null;
    const branches = usableBranches(
      membership,
      branchList.data
        ? branchList.data.filter((branch) => branch.isActive).map(({ id, name, code }) => ({ id, name, code }))
        : membership.branches,
    );
    const branch = resolveActiveBranch(branches, remembered);
    return {
      membership,
      business: membership.business,
      branches,
      branch,
      selectBranch: (branchId) => select(membership.business.id, branchId),
      can: (permission) => can(membership, permission, branch?.id),
      canIn: (permission, branchId) => can(membership, permission, branchId),
      api: withContext(api, { businessId: membership.business.id, branchId: branch?.id ?? null }),
    };
  }, [membership, branchList.data, remembered, select, api]);

  if (!value) return <AccessScreen kind="notMember" />;
  // A suspended business cuts every member's access (NEG-R5, PLA-R2).
  if (!usable) return <AccessScreen kind="suspended" />;

  return <ActiveBusinessContext.Provider value={value}>{children}</ActiveBusinessContext.Provider>;
}

export function useActiveBusiness(): ActiveBusinessValue {
  const context = useContext(ActiveBusinessContext);
  if (!context) throw new Error('useActiveBusiness must be used inside /panel/<slug>');
  return context;
}
