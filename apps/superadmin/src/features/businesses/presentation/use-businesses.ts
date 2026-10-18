'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useSession, useSignedInSession } from '@/features/session/presentation/session-provider';
import { businessesRepository } from '../data';
import type { BusinessQuery } from '../domain/admin-business';

const KEY = ['admin', 'businesses'] as const;

export function useBusinessesRepository() {
  return useRepository();
}

function useRepository() {
  const { api } = useSession();
  const { user } = useSignedInSession();
  return useMemo(
    () => businessesRepository(api, { id: user.id, name: user.displayName }),
    [api, user.id, user.displayName],
  );
}

export function useBusinesses(query: BusinessQuery) {
  const repository = useRepository();
  return useQuery({
    queryKey: [...KEY, 'list', query],
    queryFn: () => repository.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useBusiness(id: string) {
  const repository = useRepository();
  return useQuery({ queryKey: [...KEY, 'detail', id], queryFn: () => repository.get(id) });
}

export function useBusinessTotals() {
  const repository = useRepository();
  return useQuery({ queryKey: [...KEY, 'totals'], queryFn: () => repository.totals() });
}

/** Suspend (with a reason) or reactivate; refreshes lists, detail and totals. */
export function useBusinessStatusChange() {
  const repository = useRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, suspend, reason }: { id: string; suspend: boolean; reason?: string }) =>
      suspend ? repository.suspend(id, reason ?? '') : repository.reactivate(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: KEY }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'metrics'] }),
      ]),
  });
}
