import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { OnlineStoreRepository } from '../domain/online-store';
import { HttpOnlineStoreRepository } from './http-online-store-repository';
import { MockOnlineStoreRepository } from './mock-online-store-repository';

export function onlineStoreRepository(api: ApiClient, businessId: string): OnlineStoreRepository {
  return usesMockData('orders') ? new MockOnlineStoreRepository(businessId) : new HttpOnlineStoreRepository(api);
}
