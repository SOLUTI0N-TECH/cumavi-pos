import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { SubscriptionRepository } from '../domain/subscription';
import { HttpSubscriptionRepository } from './http-subscription-repository';
import { MockSubscriptionRepository } from './mock-subscription-repository';

/** Demo data or the API, per NEXT_PUBLIC_DATA_SOURCE / NEXT_PUBLIC_MOCK_MODULES. */
export function subscriptionRepository(api: ApiClient, businessId: string, reporterName: string): SubscriptionRepository {
  return usesMockData('subscription') ? new MockSubscriptionRepository(businessId, reporterName) : new HttpSubscriptionRepository(api);
}
