import type { ApiClient } from '@cumavi-pos/api-client';

import type { OnlineStorePatch, OnlineStoreRepository, OnlineStoreSettings } from '../domain/online-store';

/** `/v1/online-store` (B7). */
export class HttpOnlineStoreRepository implements OnlineStoreRepository {
  constructor(private readonly api: ApiClient) {}

  get(): Promise<OnlineStoreSettings> {
    return this.api.get<OnlineStoreSettings>('/online-store');
  }

  update(patch: OnlineStorePatch): Promise<OnlineStoreSettings> {
    return this.api.patch<OnlineStoreSettings>('/online-store', patch);
  }

  uploadBanner(file: File): Promise<OnlineStoreSettings> {
    const body = new FormData();
    body.append('file', file);
    return this.api.post<OnlineStoreSettings>('/online-store/banner', body);
  }
}
