'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { subscriptionRepository } from '../data';
import type { PaymentReportInput } from '../domain/subscription';

function useRepository() {
  const { api, business } = useActiveBusiness();
  const { user } = useSignedInSession();
  return {
    repository: useMemo(() => subscriptionRepository(api, business.id, user.displayName), [api, business.id, user.displayName]),
    businessId: business.id,
  };
}

/** Status for the banner of every member; it changes at most daily. */
export function useSubscriptionStatus() {
  const { repository, businessId } = useRepository();
  return useQuery({
    queryKey: panelKeys.subscription(businessId),
    queryFn: () => repository.status(),
    staleTime: 5 * 60 * 1000,
  });
}

/** The owner's "Plan y suscripción". */
export function useBusinessSubscription() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.subscriptionDetail(businessId), queryFn: () => repository.get() });
}

export function useReportPayment() {
  const { repository, businessId } = useRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: (input: PaymentReportInput) => repository.reportPayment(input),
    onSuccess: (subscription) => {
      queryClient.setQueryData(panelKeys.subscriptionDetail(businessId), subscription);
      return queryClient.invalidateQueries({ queryKey: panelKeys.subscription(businessId) });
    },
  });
}
