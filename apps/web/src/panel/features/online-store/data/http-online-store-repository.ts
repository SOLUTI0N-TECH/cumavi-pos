import type { ApiClient } from '@cumavi-pos/api-client';

import type { OnlineStorePatch, OnlineStoreRepository, OnlineStoreSettings } from '../domain/online-store';

/** The settings as `/v1/online-store` returns them (with the branches, not used here). */
interface ApiOnlineStore {
  isEnabled: boolean;
  tagline: string | null;
  bannerUrl: string | null;
  whatsapp: string | null;
  deliveryNote: string | null;
  deliveryBranchId: string | null;
  acceptOutsideHours: boolean;
  showOutOfStock: boolean;
}

export function onlineStoreFromApi(store: ApiOnlineStore): OnlineStoreSettings {
  return {
    enabled: store.isEnabled,
    tagline: store.tagline,
    bannerUrl: store.bannerUrl,
    whatsapp: store.whatsapp,
    deliveryNote: store.deliveryNote,
    deliveryBranchId: store.deliveryBranchId,
    acceptOrdersWhenClosed: store.acceptOutsideHours,
    showOutOfStock: store.showOutOfStock,
  };
}

/** The backend names `enabled` and `acceptOrdersWhenClosed` differently. */
export function onlineStoreBody({ enabled, acceptOrdersWhenClosed, ...rest }: OnlineStorePatch) {
  return {
    ...rest,
    ...(enabled !== undefined && { isEnabled: enabled }),
    ...(acceptOrdersWhenClosed !== undefined && { acceptOutsideHours: acceptOrdersWhenClosed }),
  };
}

/** `/v1/online-store` (B7). */
export class HttpOnlineStoreRepository implements OnlineStoreRepository {
  constructor(private readonly api: ApiClient) {}

  async get(): Promise<OnlineStoreSettings> {
    return onlineStoreFromApi(await this.api.get<ApiOnlineStore>('/online-store'));
  }

  async update(patch: OnlineStorePatch): Promise<OnlineStoreSettings> {
    return onlineStoreFromApi(await this.api.patch<ApiOnlineStore>('/online-store', onlineStoreBody(patch)));
  }

  /** The banner is a file of the business (`POST /files?purpose=banner`) the store points to. */
  async uploadBanner(file: File): Promise<OnlineStoreSettings> {
    const body = new FormData();
    body.append('file', file);
    const uploaded = await this.api.post<{ id: string }>('/files', body, { query: { purpose: 'banner' } });
    return this.update({ bannerFileId: uploaded.id });
  }
}
