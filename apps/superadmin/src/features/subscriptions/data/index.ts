import type { ApiClient } from '@cumavi-pos/api-client';

import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { mockBusinessesState } from '@/features/businesses/data';
import { usesMockData } from '@/shared/config';
import { mockDelay } from '@/shared/search';
import type { SubscriptionsRepository } from '../domain/subscription';
import { demoSubscriptionsState, type SubscriptionsState } from './demo-subscriptions';
import { HttpSubscriptionsRepository } from './http-subscriptions-repository';
import { MockSubscriptionsRepository } from './mock-subscriptions-repository';

let state: SubscriptionsState | undefined;

/** Demo data (following the businesses demo) or the proposed `/v1/admin/subscriptions` (BP8). */
export function subscriptionsRepository(api: ApiClient, actor: AuditActor): SubscriptionsRepository {
  if (usesMockData('subscriptions')) {
    state ??= demoSubscriptionsState(mockBusinessesState());
    return new MockSubscriptionsRepository(state, mockBusinessesState, mockDelay, actor);
  }
  return new HttpSubscriptionsRepository(api);
}
