import type { ApiClient } from '@cumavi-pos/api-client';

import { mockPurchasesState } from '@/panel/features/purchases/data/demo-purchases';
import { usesMockData } from '@/panel/shared/config';
import { mockDelay } from '@/panel/shared/mock-delay';
import type { CountsRepository } from '../domain/count';
import type { InventoryRepository } from '../domain/stock';
import { HttpCountsRepository } from './http-counts-repository';
import { HttpInventoryRepository } from './http-inventory-repository';
import { MockCountsRepository } from './mock-counts-repository';
import { MockInventoryRepository } from './mock-inventory-repository';

/** `api` must carry the active branch: stock, movements and transfers are those of that branch. */
export function inventoryRepository(
  api: ApiClient,
  businessId: string,
  branchId: string | null,
  userName: string,
): InventoryRepository {
  return usesMockData('inventory')
    ? new MockInventoryRepository(
        businessId,
        branchId,
        userName,
        mockDelay,
        (supplierId) => mockPurchasesState(businessId).suppliers.find((supplier) => supplier.id === supplierId)?.name ?? null,
      )
    : new HttpInventoryRepository(api);
}

/** Counts of the active branch; `api` carries it like the inventory one. */
export function countsRepository(api: ApiClient, businessId: string, branchId: string | null, userName: string): CountsRepository {
  return usesMockData('inventory')
    ? new MockCountsRepository(businessId, branchId, userName)
    : new HttpCountsRepository(api);
}
