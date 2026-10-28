'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useSession, useSignedInSession } from '@/features/session/presentation/session-provider';
import { subscriptionsRepository } from '../data';
import type { InvoiceQuery, SubscriptionQuery, SubscriptionsRepository } from '../domain/subscription';

const KEY = ['admin', 'subscriptions'] as const;

export function useSubscriptionsRepository(): SubscriptionsRepository {
  const { api } = useSession();
  const { user } = useSignedInSession();
  return useMemo(
    () => subscriptionsRepository(api, { id: user.id, name: user.displayName }),
    [api, user.id, user.displayName],
  );
}

export function useSubscriptions(query: SubscriptionQuery) {
  const repository = useSubscriptionsRepository();
  return useQuery({ queryKey: [...KEY, 'list', query], queryFn: () => repository.list(query), placeholderData: keepPreviousData });
}

export function useSubscription(businessId: string, { enabled = true }: { enabled?: boolean } = {}) {
  const repository = useSubscriptionsRepository();
  return useQuery({ queryKey: [...KEY, 'detail', businessId], queryFn: () => repository.get(businessId), enabled });
}

export function useSubscriptionSummary() {
  const repository = useSubscriptionsRepository();
  return useQuery({ queryKey: [...KEY, 'summary'], queryFn: () => repository.summary() });
}

export function useInvoices(query: InvoiceQuery) {
  const repository = useSubscriptionsRepository();
  return useQuery({
    queryKey: [...KEY, 'invoices', query],
    queryFn: () => repository.listInvoices(query),
    placeholderData: keepPreviousData,
  });
}

export function usePlans() {
  const repository = useSubscriptionsRepository();
  return useQuery({ queryKey: [...KEY, 'plans'], queryFn: () => repository.listPlans() });
}

export function useBillingSettings() {
  const repository = useSubscriptionsRepository();
  return useQuery({ queryKey: [...KEY, 'billing-settings'], queryFn: () => repository.billingSettings() });
}

/**
 * Any change of plans, subscriptions or charges: lists, detail, summary and
 * the audit log all move together.
 */
export function useSubscriptionsMutation<Input, Output>(run: (repository: SubscriptionsRepository, input: Input) => Promise<Output>) {
  const repository = useSubscriptionsRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: Input) => run(repository, input),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: KEY }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
      ]),
  });
}
