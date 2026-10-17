import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { OrdersRepository } from '../domain/order';
import { HttpOrdersRepository } from './http-orders-repository';
import { MockOrdersRepository } from './mock-orders-repository';

/** `api` must carry the active branch. Demo orders come from the demo sales: simulate with `cash`. */
export function ordersRepository(api: ApiClient, businessId: string, branchId: string | null, userName: string): OrdersRepository {
  return usesMockData('orders') ? new MockOrdersRepository(businessId, branchId, userName) : new HttpOrdersRepository(api);
}
