'use client';

import { keepPreviousData, useInfiniteQuery } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { panelKeys } from '@/panel/shared/query-keys';
import { auditRepository } from '../data';
import type { AuditQuery } from '../domain/audit';

/** Audit entries of the whole business, newest first ("Ver más"). */
export function useAuditLog(query: Omit<AuditQuery, 'cursor'>) {
  const { api, business } = useActiveBusiness();
  const repository = useMemo(() => auditRepository(api, business.id), [api, business.id]);
  return useInfiniteQuery({
    queryKey: panelKeys.audit(business.id, query),
    queryFn: ({ pageParam }) => repository.list({ ...query, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
  });
}
