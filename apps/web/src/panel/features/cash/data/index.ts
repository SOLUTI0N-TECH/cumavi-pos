import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { CashRepository } from '../domain/cash';
import { HttpCashRepository } from './http-cash-repository';
import { MockCashRepository } from './mock-cash-repository';

/** `api` must carry the branch whose sessions are read. */
export function cashRepository(api: ApiClient, businessId: string, branchId: string | null): CashRepository {
  return usesMockData('cash') ? new MockCashRepository(businessId, branchId) : new HttpCashRepository(api);
}
