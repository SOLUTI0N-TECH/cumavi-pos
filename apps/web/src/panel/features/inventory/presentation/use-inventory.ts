'use client';

import { keepPreviousData, useInfiniteQuery, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { panelKeys } from '@/panel/shared/query-keys';
import { countsRepository, inventoryRepository } from '../data';
import type { CountInput } from '../domain/count';
import type { MovementBatch, MovementQuery, StockQuery, TransferInput, TransferQuery } from '../domain/stock';

export function useInventoryRepository() {
  const { api, business, branch } = useActiveBusiness();
  const { user } = useSignedInSession();
  const branchId = branch?.id ?? null;
  return useMemo(
    () => ({
      businessId: business.id,
      branchId,
      repository: inventoryRepository(api, business.id, branchId, user.displayName),
    }),
    [api, business.id, branchId, user.displayName],
  );
}

/** Variant rows with the stock of the active branch (or every branch); keeps the last page while filtering. */
export function useStock(query: StockQuery, { enabled = true }: { enabled?: boolean } = {}) {
  const { repository, businessId, branchId } = useInventoryRepository();
  return useQuery({
    queryKey: panelKeys.stock(businessId, branchId, query),
    queryFn: () => repository.listStock(query),
    placeholderData: keepPreviousData,
    enabled,
  });
}

/** Movements of the active branch, newest first, a page at a time ("Ver más"). */
export function useMovements(query: Omit<MovementQuery, 'cursor'>) {
  const { repository, businessId, branchId } = useInventoryRepository();
  return useInfiniteQuery({
    queryKey: panelKeys.movements(businessId, branchId, query),
    queryFn: ({ pageParam }) => repository.listMovements({ ...query, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
  });
}

export function useTransfers(query: TransferQuery) {
  const { repository, businessId, branchId } = useInventoryRepository();
  return useQuery({
    queryKey: panelKeys.transfers(businessId, branchId, query),
    queryFn: () => repository.listTransfers(query),
    placeholderData: keepPreviousData,
  });
}

export function useTransfer(id: string) {
  const { repository, businessId } = useInventoryRepository();
  return useQuery({ queryKey: panelKeys.transfer(businessId, id), queryFn: () => repository.getTransfer(id) });
}

/** Counts of the active branch (B10). */
function useCountsRepository() {
  const { api, business, branch } = useActiveBusiness();
  const { user } = useSignedInSession();
  const branchId = branch?.id ?? null;
  return useMemo(
    () => ({ businessId: business.id, branchId, repository: countsRepository(api, business.id, branchId, user.displayName) }),
    [api, business.id, branchId, user.displayName],
  );
}

export function useCounts() {
  const { repository, businessId, branchId } = useCountsRepository();
  return useQuery({ queryKey: panelKeys.counts(businessId, branchId), queryFn: () => repository.listCounts(), enabled: Boolean(branchId) });
}

export function useCount(id: string) {
  const { repository, businessId } = useCountsRepository();
  return useQuery({ queryKey: panelKeys.count(businessId, id), queryFn: () => repository.getCount(id) });
}

/** Applying a count changes stock: refresh inventory and products; saving refreshes the count. */
export function useCountMutations() {
  const { repository, businessId, branchId } = useCountsRepository();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: panelKeys.inventory(businessId) }),
      queryClient.invalidateQueries({ queryKey: panelKeys.products(businessId) }),
    ]);
  return {
    create: useMutation({
      mutationFn: ({ input, idempotencyKey }: { input: CountInput; idempotencyKey: string }) => repository.createCount(input, idempotencyKey),
      onSuccess: refresh,
    }),
    save: useMutation({
      mutationFn: ({ id, lines }: { id: string; lines: { lineId: string; counted: number | null }[] }) => repository.saveCount(id, lines),
      onSuccess: (count) => {
        queryClient.setQueryData(panelKeys.count(businessId, count.id), count);
        return queryClient.invalidateQueries({ queryKey: panelKeys.counts(businessId, branchId) });
      },
    }),
    apply: useMutation({ mutationFn: (id: string) => repository.applyCount(id), onSettled: refresh }),
    cancel: useMutation({ mutationFn: (id: string) => repository.cancelCount(id), onSettled: refresh }),
  };
}

/** Every write changes stock: refresh inventory and products (their stock and levels). */
export function useInventoryMutations() {
  const { repository, businessId } = useInventoryRepository();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: panelKeys.inventory(businessId) }),
      queryClient.invalidateQueries({ queryKey: panelKeys.products(businessId) }),
    ]);
  return {
    record: useMutation({
      mutationFn: ({ batch, idempotencyKey }: { batch: MovementBatch; idempotencyKey: string }) =>
        repository.recordMovements(batch, idempotencyKey),
      onSuccess: refresh,
    }),
    createTransfer: useMutation({
      mutationFn: ({ input, idempotencyKey }: { input: TransferInput; idempotencyKey: string }) =>
        repository.createTransfer(input, idempotencyKey),
      onSuccess: refresh,
    }),
    sendTransfer: useMutation({ mutationFn: (id: string) => repository.sendTransfer(id), onSettled: refresh }),
    receiveTransfer: useMutation({
      mutationFn: ({
        id,
        lines,
        note,
      }: {
        id: string;
        lines: { variantId: string; quantityReceived: number }[];
        note?: string;
      }) => repository.receiveTransfer(id, lines, note),
      onSettled: refresh,
    }),
    cancelTransfer: useMutation({ mutationFn: (id: string) => repository.cancelTransfer(id), onSettled: refresh }),
    setMinStock: useMutation({
      mutationFn: ({ productId, variantId, minStock }: { productId: string; variantId: string; minStock: number | null }) =>
        repository.setMinStock({ productId, variantId }, minStock),
      onSuccess: refresh,
    }),
  };
}
