'use client';

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { salesRepository } from '../data';
import type { ReturnQuery, SaleQuery } from '../domain/sale';

export function useSalesRepository() {
  const { api, business, branch, can } = useActiveBusiness();
  const { user } = useSignedInSession();
  const branchId = branch?.id ?? null;
  const onlyOwn = !can('sale.view_all');
  return useMemo(
    () => ({
      businessId: business.id,
      branchId,
      repository: salesRepository(api, business.id, branchId, {
        onlyCashier: onlyOwn ? user.displayName : null,
        userName: user.displayName,
      }),
    }),
    [api, business.id, branchId, onlyOwn, user.displayName],
  );
}

/** Sales of the active branch, newest first, with the totals of the filter ("Ver más"). */
export function useSales(query: Omit<SaleQuery, 'cursor'>) {
  const { repository, businessId, branchId } = useSalesRepository();
  return useInfiniteQuery({
    queryKey: panelKeys.saleList(businessId, branchId, query),
    queryFn: ({ pageParam }) => repository.list({ ...query, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
  });
}

export function useSale(id: string) {
  const { repository, businessId } = useSalesRepository();
  return useQuery({ queryKey: panelKeys.sale(businessId, id), queryFn: () => repository.get(id) });
}

export function useSaleReceipt(id: string) {
  const { repository, businessId } = useSalesRepository();
  return useQuery({ queryKey: [...panelKeys.sale(businessId, id), 'receipt'], queryFn: () => repository.receipt(id) });
}

export function useSalesSummary(range: { from: string; to: string; previousFrom: string; previousTo: string }, enabled: boolean) {
  const { repository, businessId, branchId } = useSalesRepository();
  return useQuery({
    queryKey: panelKeys.salesSummary(businessId, branchId, range),
    queryFn: () => repository.summary(range),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useReturns(query: Omit<ReturnQuery, 'cursor'>) {
  const { repository, businessId, branchId } = useSalesRepository();
  return useInfiniteQuery({
    queryKey: panelKeys.returns(businessId, branchId, query),
    queryFn: ({ pageParam }) => repository.listReturns({ ...query, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

/** A void changes the sale, the history totals and the open register's summary. */
export function useCancelSale() {
  const { repository, businessId } = useSalesRepository();
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: ({ id, reason, idempotencyKey }: { id: string; reason: string; idempotencyKey: string }) =>
      repository.cancel(id, reason, idempotencyKey),
    onSettled: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: panelKeys.sales(businessId) }),
        queryClient.invalidateQueries({ queryKey: panelKeys.cash(businessId) }),
        queryClient.invalidateQueries({ queryKey: panelKeys.inventory(businessId) }),
      ]),
  });
}
