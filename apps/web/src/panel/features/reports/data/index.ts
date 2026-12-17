import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { ReportsRepository } from '../domain/report';
import { HttpReportsRepository } from './http-reports-repository';
import { MockReportsRepository } from './mock-reports-repository';

/**
 * Demo reports read the other demos: simulate `reports` together with them.
 * With the API, the reports are computed from the backend's lists of the
 * branches the member may use.
 */
export function reportsRepository(
  api: ApiClient,
  businessId: string,
  financial: boolean,
  branchIds: readonly string[],
): ReportsRepository {
  return usesMockData('reports') ? new MockReportsRepository(businessId, financial) : new HttpReportsRepository(api, branchIds, financial);
}
