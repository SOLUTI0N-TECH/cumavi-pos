'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { teamRepository } from '../data';
import type { InvitationInput, MemberPatch } from '../domain/member';

function useRepository() {
  const { api, business } = useActiveBusiness();
  const { user } = useSignedInSession();
  return useMemo(
    () => ({ businessId: business.id, repository: teamRepository(api, business.id, user.displayName) }),
    [api, business.id, user.displayName],
  );
}

export function useMembers() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.members(businessId), queryFn: () => repository.listMembers() });
}

export function useInvitations(enabled: boolean) {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.invitations(businessId), queryFn: () => repository.listInvitations(), enabled });
}

/** Team changes move role counts and the audit log: refresh them too. */
export function useTeamMutations() {
  const { repository, businessId } = useRepository();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: panelKeys.team(businessId) }),
      queryClient.invalidateQueries({ queryKey: panelKeys.roles(businessId) }),
      queryClient.invalidateQueries({ queryKey: ['panel', businessId, 'audit'] }),
    ]);
  return {
    invite: useMutation({ mutationFn: (input: InvitationInput) => repository.invite(input), onSuccess: refresh }),
    revoke: useMutation({ mutationFn: (id: string) => repository.revokeInvitation(id), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: MemberPatch }) => repository.updateMember(id, patch),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => repository.removeMember(id), onSuccess: refresh }),
  };
}
