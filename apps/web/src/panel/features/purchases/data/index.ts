import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { PurchasesRepository } from '../domain/purchase';
import { HttpPurchasesRepository } from './http-purchases-repository';
import { MockPurchasesRepository } from './mock-purchases-repository';

/**
 * `api` must carry the active branch: receipts happen there. Demo receipts add
 * stock through the inventory demo, so simulate `purchases` with `inventory`.
 */
export function purchasesRepository(
  api: ApiClient,
  businessId: string,
  branchId: string | null,
  userName: string,
): PurchasesRepository {
  return usesMockData('purchases')
    ? new MockPurchasesRepository(businessId, branchId, userName)
    : new HttpPurchasesRepository(api);
}
