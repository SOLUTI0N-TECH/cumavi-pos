'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo, useSyncExternalStore } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { panelKeys } from '@/panel/shared/query-keys';
import { onlineStoreRepository } from '../data';
import type { OnlineStorePatch } from '../domain/online-store';

function useRepository() {
  const { api, business } = useActiveBusiness();
  return useMemo(() => ({ businessId: business.id, repository: onlineStoreRepository(api, business.id) }), [api, business.id]);
}

export function useOnlineStore() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.onlineStore(businessId), queryFn: () => repository.get() });
}

export function useOnlineStoreMutations() {
  const { repository, businessId } = useRepository();
  const queryClient = useQueryClient();
  const store = (settings: Awaited<ReturnType<typeof repository.get>>) =>
    queryClient.setQueryData(panelKeys.onlineStore(businessId), settings);
  return {
    update: useMutation({ mutationFn: (patch: OnlineStorePatch) => repository.update(patch), onSuccess: store }),
    uploadBanner: useMutation({ mutationFn: (file: File) => repository.uploadBanner(file), onSuccess: store }),
  };
}

const noSubscription = () => () => {};

/** Public address of the store (same origin as the panel): `https://cumavi.shop/illimani-store/`. */
export function useStoreUrl(): string {
  const { business } = useActiveBusiness();
  const origin = useSyncExternalStore(noSubscription, () => window.location.origin, () => '');
  return `${origin}/${business.slug}/`;
}
