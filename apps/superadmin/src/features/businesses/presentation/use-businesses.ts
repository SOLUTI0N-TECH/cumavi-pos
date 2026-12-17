'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useSession, useSignedInSession } from '@/features/session/presentation/session-provider';
import { businessesRepository } from '../data';
import type { BusinessQuery } from '../domain/admin-business';
import type { AssistedRegistrationInput } from '../domain/registration';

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

/** BP6: registers a business and invites its owner. */
export function useCreateBusiness() {
  const repository = useRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: AssistedRegistrationInput) => repository.create(input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: KEY }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'metrics'] }),
      ]),
  });
}

export function useRenewOwnerInvitation() {
  const repository = useRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (id: string) => repository.renewOwnerInvitation(id),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: KEY }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
      ]),
  });
}

/** BP7: internal notes of a business, newest first. */
export function useBusinessNotes(id: string, { enabled = true }: { enabled?: boolean } = {}) {
  const repository = useRepository();
  return useQuery({ queryKey: [...KEY, 'notes', id], queryFn: () => repository.listNotes(id), enabled });
}

export function useAddNote(id: string) {
  const repository = useRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (text: string) => repository.addNote(id, text),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: [...KEY, 'notes', id] }),
  });
}

/** Temporary password for the owner; the audit log records it on the backend. */
export function useResetOwnerPassword() {
  const repository = useRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (userId: string) => repository.resetOwnerPassword(userId),
    onSuccess: () => queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
  });
}
