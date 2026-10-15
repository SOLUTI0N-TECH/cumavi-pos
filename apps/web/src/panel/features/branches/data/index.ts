import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { BranchesRepository } from '../domain/branch';
import { HttpBranchesRepository } from './http-branches-repository';
import { MockBranchesRepository } from './mock-branches-repository';

/** Demo data or the API, per NEXT_PUBLIC_DATA_SOURCE / NEXT_PUBLIC_MOCK_MODULES. */
export function branchesRepository(api: ApiClient, businessId: string): BranchesRepository {
  return usesMockData('branches') ? new MockBranchesRepository(businessId) : new HttpBranchesRepository(api);
}
