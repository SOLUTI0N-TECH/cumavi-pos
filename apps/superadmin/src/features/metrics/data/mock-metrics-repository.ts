import type { AdminBusiness } from '@/features/businesses/domain/admin-business';
import type { AdminUser } from '@/features/users/domain/admin-user';
import { mockDelay } from '@/shared/search';
import { type MetricsRepository, type PlatformMetrics, platformMetrics } from '../domain/platform-metrics';

/** Metrics computed over the businesses and users demos of this page load. */
export class MockMetricsRepository implements MetricsRepository {
  constructor(
    private readonly businesses: () => readonly AdminBusiness[],
    private readonly users: () => readonly AdminUser[],
    private readonly delay: () => Promise<void> = mockDelay,
    private readonly now: () => number = Date.now,
  ) {}

  async get(weeks: number): Promise<PlatformMetrics> {
    await this.delay();
    return platformMetrics(this.businesses(), this.users(), { now: this.now(), weeks });
  }
}
