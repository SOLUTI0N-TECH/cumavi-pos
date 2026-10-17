'use client';

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { ordersRepository } from '../data';
import type { OrderEdit, OrderQuery } from '../domain/order';

/**
 * The board polls while the socket of B7 (`order.created`, `order.updated`)
 * is not wired; with it, this only backs up a lost connection.
 */
export const BOARD_REFRESH_MS = 15_000;

export function useOrdersRepository() {
  const { api, business, branch } = useActiveBusiness();
  const { user } = useSignedInSession();
  const branchId = branch?.id ?? null;
  return useMemo(
    () => ({
      businessId: business.id,
      branchId,
      repository: ordersRepository(api, business.id, branchId, user.displayName),
    }),
    [api, business.id, branchId, user.displayName],
  );
}

/** Open orders of the active branch (the board), refreshed every few seconds. */
export function useBoardOrders() {
  const { repository, businessId, branchId } = useOrdersRepository();
  const query = { status: 'open' as const, limit: 100 };
  return useQuery({
    queryKey: panelKeys.orderList(businessId, branchId, query),
    queryFn: () => repository.list(query),
    refetchInterval: BOARD_REFRESH_MS,
    refetchIntervalInBackground: true,
    enabled: Boolean(branchId),
  });
}

/** Delivered and cancelled orders ("Ver más"). */
export function useOrderHistory(query: Omit<OrderQuery, 'cursor'>) {
  const { repository, businessId, branchId } = useOrdersRepository();
  return useInfiniteQuery({
    queryKey: panelKeys.orderList(businessId, branchId, query),
    queryFn: ({ pageParam }) => repository.list({ ...query, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    placeholderData: keepPreviousData,
    enabled: Boolean(branchId),
  });
}

export function useOrder(id: string) {
  const { repository, businessId } = useOrdersRepository();
  return useQuery({
    queryKey: panelKeys.order(businessId, id),
    queryFn: () => repository.get(id),
    refetchInterval: BOARD_REFRESH_MS,
  });
}

export function useOrderMutations() {
  const { repository, businessId } = useOrdersRepository();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: panelKeys.orders(businessId) });
  return {
    setStatus: useMutation({
      mutationFn: ({
        id,
        to,
        note,
        deliveryFee,
      }: {
        id: string;
        to: 'confirmed' | 'ready' | 'cancelled';
        note?: string;
        deliveryFee?: number;
      }) => repository.setStatus(id, to, { note, deliveryFee }),
      onSettled: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, edit }: { id: string; edit: OrderEdit }) => repository.update(id, edit),
      onSettled: refresh,
    }),
  };
}
