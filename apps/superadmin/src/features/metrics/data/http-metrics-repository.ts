import type { ApiClient } from '@cumavi-pos/api-client';

import type { MetricsRepository, PlatformMetrics } from '../domain/platform-metrics';

/** `GET /v1/admin/metrics?weeks` (proposed BP3). */
export class HttpMetricsRepository implements MetricsRepository {
  constructor(private readonly api: ApiClient) {}

  get(weeks: number): Promise<PlatformMetrics> {
    return this.api.get<PlatformMetrics>('/admin/metrics', { query: { weeks } });
  }
}
