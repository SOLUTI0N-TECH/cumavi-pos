import type { ApiClient } from '@cumavi-pos/api-client';

import { mockBusinessesState } from '@/features/businesses/data';
import { mockUsersState } from '@/features/users/data';
import { usesMockData } from '@/shared/config';
import type { MetricsRepository } from '../domain/platform-metrics';
import { HttpMetricsRepository } from './http-metrics-repository';
import { MockMetricsRepository } from './mock-metrics-repository';

/** Demo metrics follow the businesses and users demos (suspending one changes them). */
export function metricsRepository(api: ApiClient): MetricsRepository {
  return usesMockData('metrics') ? new MockMetricsRepository(mockBusinessesState, mockUsersState) : new HttpMetricsRepository(api);
}
