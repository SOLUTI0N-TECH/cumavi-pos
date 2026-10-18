import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { ReportsRepository } from '../domain/report';
import { HttpReportsRepository } from './http-reports-repository';
import { MockReportsRepository } from './mock-reports-repository';

/** Demo reports read the other demos: simulate `reports` together with them. */
export function reportsRepository(api: ApiClient, businessId: string, financial: boolean): ReportsRepository {
  return usesMockData('reports') ? new MockReportsRepository(businessId, financial) : new HttpReportsRepository(api);
}
