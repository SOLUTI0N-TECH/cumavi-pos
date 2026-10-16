'use client';

import { withContext } from '@cumavi-pos/api-client';
import { keepPreviousData, useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { panelKeys } from '@/panel/shared/query-keys';
import { cashRepository } from '../data';
import type { CashSessionQuery } from '../domain/cash';

/** Open sessions refresh on their own while the page is open. */
const LIVE_REFRESH_MS = 30_000;

/** Repository for one branch: cash permissions are per branch, so each call carries its branch. */
function useRepositoryFor(branchId: string | null) {
  const { api, business } = useActiveBusiness();
  return useMemo(
    () => cashRepository(withContext(api, { businessId: business.id, branchId }), business.id, branchId),
    [api, business.id, branchId],
  );
}

/** Branches where the member watches the registers (cash.view_all_sessions). */
export function useCashBranches() {
  const { branches, canIn } = useActiveBusiness();
  return branches.filter((branch) => canIn('cash.view_all_sessions', branch.id));
}

/** Open sessions of every branch the member watches, with their live summary. */
export function useOpenSessions() {
  const { api, business } = useActiveBusiness();
  const branches = useCashBranches();
  return useQueries({
    queries: branches.map((branch) => ({
      queryKey: panelKeys.openSessions(business.id, branch.id),
      queryFn: () =>
        cashRepository(withContext(api, { businessId: business.id, branchId: branch.id }), business.id, branch.id).listOpen(),
      refetchInterval: LIVE_REFRESH_MS,
    })),
  });
}

/** Closed and open sessions of the active branch, newest first ("Ver más"). */
export function useCashSessions(query: Omit<CashSessionQuery, 'cursor'>) {
  const { business, branch } = useActiveBusiness();
  const repository = useRepositoryFor(branch?.id ?? null);
  return useInfiniteQuery({
    queryKey: panelKeys.cashSessions(business.id, branch?.id ?? null, query),
    queryFn: ({ pageParam }) => repository.listSessions({ ...query, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
    enabled: Boolean(branch),
  });
}

/** A session and its cash movements, read in the session's own branch. */
export function useCashSession(sessionId: string, branchId: string | null) {
  const { business, branch } = useActiveBusiness();
  const repository = useRepositoryFor(branchId ?? branch?.id ?? null);
  const session = useQuery({
    queryKey: panelKeys.cashSession(business.id, sessionId),
    queryFn: () => repository.getSession(sessionId),
    refetchInterval: (query) => (query.state.data?.status === 'open' ? LIVE_REFRESH_MS : false),
  });
  const movements = useQuery({
    queryKey: [...panelKeys.cashSession(business.id, sessionId), 'movements'],
    queryFn: () => repository.listMovements(sessionId),
  });
  return { session, movements };
}
