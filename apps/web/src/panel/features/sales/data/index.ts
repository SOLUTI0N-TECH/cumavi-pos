import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { SalesRepository } from '../domain/sale';
import { HttpSalesRepository } from './http-sales-repository';
import { MockSalesRepository } from './mock-sales-repository';

/**
 * `api` must carry the active branch. `onlyCashier` mirrors, in the demo data,
 * the server rule for members with `sale.view_own` only.
 */
export function salesRepository(
  api: ApiClient,
  businessId: string,
  branchId: string | null,
  { onlyCashier, userName }: { onlyCashier: string | null; userName: string },
): SalesRepository {
  // Sales and cash share the demo data: their totals must agree.
  return usesMockData('cash')
    ? new MockSalesRepository(businessId, branchId, onlyCashier, userName)
    : new HttpSalesRepository(api);
}
