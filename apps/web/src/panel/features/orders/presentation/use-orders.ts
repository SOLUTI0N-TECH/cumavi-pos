'use client';

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useEffect, useMemo, useState } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { currentAccessToken, useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelConfig, usesMockData } from '@/panel/shared/config';
import { panelKeys } from '@/panel/shared/query-keys';
import { connectRealtime } from '@/panel/shared/realtime';
import { ordersRepository } from '../data';
import type { OrderEdit, OrderQuery } from '../domain/order';

/** How often the board asks for orders without the backend's socket (mock data or a lost connection). */
export const BOARD_REFRESH_MS = 15_000;
/** With the socket connected, polling only backs up a missed event. */
export const BOARD_BACKUP_MS = 60_000;

/** Backend events that change the orders of a branch. */
const ORDER_EVENTS = ['order.created', 'order.updated'] as const;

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

/**
 * Listens to the backend's socket (`order.created`, `order.updated`) for the
 * active branch and refreshes the orders at once. Returns whether it is connected.
 */
export function useOrdersRealtime(): boolean {
  const { businessId, branchId } = useOrdersRepository();
  const queryClient = useQueryClient();
  const [connected, setConnected] = useState(false);

  useEffect(() => {
    if (usesMockData('orders') || !branchId) return;
    const disconnect = connectRealtime({
      apiUrl: panelConfig.apiUrl,
      getToken: currentAccessToken,
      businessId,
      branchId,
      events: ORDER_EVENTS,
      onEvent: () => queryClient.invalidateQueries({ queryKey: panelKeys.orders(businessId) }),
      onStatus: setConnected,
    });
    return () => {
      disconnect();
      setConnected(false);
    };
  }, [businessId, branchId, queryClient]);

  return connected;
}

/** Open orders of the active branch (the board): at once with the socket, polled without it. */
export function useBoardOrders() {
  const { repository, businessId, branchId } = useOrdersRepository();
  const live = useOrdersRealtime();
  const query = { status: 'open' as const, limit: 100 };
  return useQuery({
    queryKey: panelKeys.orderList(businessId, branchId, query),
    queryFn: () => repository.list(query),
    refetchInterval: live ? BOARD_BACKUP_MS : BOARD_REFRESH_MS,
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
