'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { panelKeys } from '@/panel/shared/query-keys';
import { paymentMethodsRepository } from '../data';
import type { PaymentMethodInput, PaymentMethodPatch } from '../domain/payment-method';

function useRepository() {
  const { api, business } = useActiveBusiness();
  const repository = useMemo(() => paymentMethodsRepository(api, business.id), [api, business.id]);
  return { repository, businessId: business.id };
}

/** Every method, inactive ones included, in their order. */
export function usePaymentMethods() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.paymentMethods(businessId), queryFn: () => repository.list(true) });
}

export function usePaymentMethodMutations() {
  const { repository, businessId } = useRepository();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: panelKeys.paymentMethods(businessId) });
  return {
    create: useMutation({ mutationFn: (input: PaymentMethodInput) => repository.create(input), onSuccess: refresh }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: PaymentMethodPatch }) => repository.update(id, patch),
      onSuccess: refresh,
    }),
    reorder: useMutation({ mutationFn: (ids: string[]) => repository.reorder(ids), onSettled: refresh }),
    uploadQr: useMutation({
      mutationFn: ({ id, file }: { id: string; file: File }) => repository.uploadQr(id, file),
      onSuccess: refresh,
    }),
  };
}
