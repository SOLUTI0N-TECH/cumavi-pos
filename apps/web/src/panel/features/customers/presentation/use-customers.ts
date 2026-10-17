'use client';

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { panelKeys } from '@/panel/shared/query-keys';
import { customersRepository } from '../data';
import type { CustomerInput, CustomerQuery } from '../domain/customer';

export function useCustomersRepository() {
  const { api, business } = useActiveBusiness();
  return useMemo(
    () => ({ businessId: business.id, repository: customersRepository(api, business.id) }),
    [api, business.id],
  );
}

export function useCustomers(query: CustomerQuery) {
  const { repository, businessId } = useCustomersRepository();
  return useQuery({
    queryKey: panelKeys.customerList(businessId, query),
    queryFn: () => repository.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useCustomer(id: string) {
  const { repository, businessId } = useCustomersRepository();
  return useQuery({ queryKey: panelKeys.customer(businessId, id), queryFn: () => repository.get(id) });
}

/** Purchases of the customer in every branch, newest first ("Ver más"). */
export function useCustomerSales(id: string, enabled: boolean) {
  const { repository, businessId } = useCustomersRepository();
  return useInfiniteQuery({
    queryKey: [...panelKeys.customer(businessId, id), 'sales'],
    queryFn: ({ pageParam }) => repository.sales(id, pageParam ?? undefined),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  });
}

/** Online orders of the customer in every branch. */
export function useCustomerOrders(id: string, enabled: boolean) {
  const { repository, businessId } = useCustomersRepository();
  return useQuery({
    queryKey: [...panelKeys.customer(businessId, id), 'orders'],
    queryFn: () => repository.orders(id),
    enabled,
  });
}

export function useCustomerMutations() {
  const { repository, businessId } = useCustomersRepository();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: panelKeys.customers(businessId) });
  return {
    create: useMutation({
      mutationFn: ({ id, input }: { id: string; input: CustomerInput }) => repository.create(id, input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: Partial<CustomerInput> }) => repository.update(id, patch),
      onSuccess: refresh,
    }),
    remove: useMutation({ mutationFn: (id: string) => repository.remove(id), onSuccess: refresh }),
  };
}
