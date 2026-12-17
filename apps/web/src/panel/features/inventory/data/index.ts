import type { ApiClient } from '@cumavi-pos/api-client';

import { mockPurchasesState } from '@/panel/features/purchases/data/demo-purchases';
import { usesMockData } from '@/panel/shared/config';
import { mockDelay } from '@/panel/shared/mock-delay';
import type { CountsRepository } from '../domain/count';
import type { InventoryRepository } from '../domain/stock';
import { BrowserCountsRepository } from './browser-counts-repository';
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

/**
 * Counts of the active branch; `api` carries it like the inventory one.
 * Without `/v1/inventory-counts` in the backend, the count in progress lives
 * in this browser and applying it records real stock adjustments.
 */
export function countsRepository(api: ApiClient, businessId: string, branchId: string | null, userName: string): CountsRepository {
  return usesMockData('counts')
    ? new MockCountsRepository(businessId, branchId, userName)
    : new BrowserCountsRepository(api, businessId, branchId, userName);
}
