'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { panelKeys } from '@/panel/shared/query-keys';
import { branchesRepository } from '../data';
import type { BranchInput, BranchPatch, OpeningHoursRange } from '../domain/branch';

function useRepository() {
  const { api, business } = useActiveBusiness();
  const repository = useMemo(() => branchesRepository(api, business.id), [api, business.id]);
  return { repository, businessId: business.id };
}

/** Same query as the branch switcher's, so both stay in sync. */
export function useBranches() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.branches(businessId), queryFn: () => repository.list() });
}

export function useBranch(id: string, { enabled = true }: { enabled?: boolean } = {}) {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.branch(businessId, id), queryFn: () => repository.get(id), enabled: enabled && Boolean(id) });
}

/** Mutations of branches and their cash registers; each refreshes the list and the detail. */
export function useBranchMutations() {
  const { repository, businessId } = useRepository();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: panelKeys.branches(businessId) });

  return {
    create: useMutation({ mutationFn: (input: BranchInput) => repository.create(input), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: BranchPatch }) => repository.update(id, patch),
      onSuccess: refresh,
    }),
    setOpeningHours: useMutation({
      mutationFn: ({ id, ranges }: { id: string; ranges: OpeningHoursRange[] }) =>
        repository.setOpeningHours(id, ranges),
      onSuccess: refresh,
    }),
    createRegister: useMutation({
      mutationFn: ({ branchId, name }: { branchId: string; name: string }) =>
        repository.createCashRegister(branchId, name),
      onSuccess: refresh,
    }),
    updateRegister: useMutation({
      mutationFn: ({
        branchId,
        id,
        patch,
      }: {
        branchId: string;
        id: string;
        patch: { name?: string; isActive?: boolean };
      }) => repository.updateCashRegister(branchId, id, patch),
      onSuccess: refresh,
    }),
  };
}
