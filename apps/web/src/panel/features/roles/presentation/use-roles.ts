'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { rolesRepository } from '../data';
import type { RoleInput } from '../domain/role';

function useRepository() {
  const { api, business } = useActiveBusiness();
  const { user } = useSignedInSession();
  return useMemo(
    () => ({ businessId: business.id, repository: rolesRepository(api, business.id, user.displayName) }),
    [api, business.id, user.displayName],
  );
}

export function useRoles() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.roles(businessId), queryFn: () => repository.list() });
}

/** Role changes rename members' roles and move counts: refresh the team too. */
export function useRoleMutations() {
  const { repository, businessId } = useRepository();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: panelKeys.roles(businessId) }),
      queryClient.invalidateQueries({ queryKey: panelKeys.team(businessId) }),
    ]);
  return {
    create: useMutation({ mutationFn: (input: RoleInput) => repository.create(input), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: Partial<RoleInput> }) => repository.update(id, patch),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => repository.remove(id), onSuccess: refresh }),
  };
}
