import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { InventoryRepository } from '../domain/stock';
import { HttpInventoryRepository } from './http-inventory-repository';
import { MockInventoryRepository } from './mock-inventory-repository';

/** `api` must carry the active branch: stock, movements and transfers are those of that branch. */
export function inventoryRepository(
  api: ApiClient,
  businessId: string,
  branchId: string | null,
  userName: string,
): InventoryRepository {
  return usesMockData('inventory')
    ? new MockInventoryRepository(businessId, branchId, userName)
    : new HttpInventoryRepository(api);
}
