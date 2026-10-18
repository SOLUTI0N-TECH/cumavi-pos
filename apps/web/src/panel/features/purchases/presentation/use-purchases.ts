'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { purchasesRepository } from '../data';
import type { PaymentInput, PurchaseOrderInput, PurchaseQuery, ReceiptInput } from '../domain/purchase';
import type { SupplierInput, SupplierPatch } from '../domain/supplier';

export function usePurchasesRepository() {
  const { api, business, branch } = useActiveBusiness();
  const { user } = useSignedInSession();
  const branchId = branch?.id ?? null;
  return useMemo(
    () => ({ businessId: business.id, repository: purchasesRepository(api, business.id, branchId, user.displayName) }),
    [api, business.id, branchId, user.displayName],
  );
}

export function useSuppliers({ includeInactive = false, enabled = true }: { includeInactive?: boolean; enabled?: boolean } = {}) {
  const { repository, businessId } = usePurchasesRepository();
  return useQuery({
    queryKey: panelKeys.suppliers(businessId, includeInactive),
    queryFn: () => repository.listSuppliers(includeInactive),
    enabled,
  });
}

export function usePurchaseOrders(query: PurchaseQuery) {
  const { repository, businessId } = usePurchasesRepository();
  return useQuery({
    queryKey: panelKeys.purchaseList(businessId, query),
    queryFn: () => repository.listOrders(query),
    placeholderData: keepPreviousData,
  });
}

export function usePurchaseOrder(id: string) {
  const { repository, businessId } = usePurchasesRepository();
  return useQuery({ queryKey: panelKeys.purchase(businessId, id), queryFn: () => repository.getOrder(id) });
}

export function usePayables({ enabled = true }: { enabled?: boolean } = {}) {
  const { repository, businessId } = usePurchasesRepository();
  return useQuery({ queryKey: panelKeys.payables(businessId), queryFn: () => repository.listPayables(), enabled });
}

export function useSupplierMutations() {
  const { repository, businessId } = usePurchasesRepository();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: panelKeys.purchases(businessId) });
  return {
    create: useMutation({
      mutationFn: ({ id, input }: { id: string; input: SupplierInput }) => repository.createSupplier(id, input),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, patch }: { id: string; patch: SupplierPatch }) => repository.updateSupplier(id, patch),
      onSuccess: refresh,
    }),
  };
}

/**
 * Every write refreshes purchases; receipts also change stock and costs, and
 * payments from a register change its cash.
 */
export function usePurchaseMutations() {
  const { repository, businessId } = usePurchasesRepository();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: panelKeys.purchases(businessId) });
  const refreshStock = () =>
    Promise.all([
      refresh(),
      queryClient.invalidateQueries({ queryKey: panelKeys.inventory(businessId) }),
      queryClient.invalidateQueries({ queryKey: panelKeys.products(businessId) }),
    ]);
  return {
    create: useMutation({
      mutationFn: ({ input, idempotencyKey }: { input: PurchaseOrderInput; idempotencyKey: string }) =>
        repository.createOrder(input, idempotencyKey),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: PurchaseOrderInput }) => repository.updateOrder(id, input),
      onSuccess: refresh,
    }),
    confirm: useMutation({ mutationFn: (id: string) => repository.confirmOrder(id), onSettled: refresh }),
    receive: useMutation({
      mutationFn: ({ id, input }: { id: string; input: ReceiptInput }) => repository.receive(id, input),
      onSettled: refreshStock,
    }),
    cancel: useMutation({
      mutationFn: ({ id, reason }: { id: string; reason: string }) => repository.cancel(id, reason),
      onSettled: refresh,
    }),
    pay: useMutation({
      mutationFn: ({ id, input }: { id: string; input: PaymentInput }) => repository.pay(id, input),
      onSettled: () =>
        Promise.all([refresh(), queryClient.invalidateQueries({ queryKey: panelKeys.cash(businessId) })]),
    }),
  };
}
