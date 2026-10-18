import type { ApiClient } from '@cumavi-pos/api-client';

import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { usesMockData } from '@/shared/config';
import { mockDelay } from '@/shared/search';
import type { AdminBusinessDetail, BusinessesRepository } from '../domain/admin-business';
import { demoBusinesses } from './demo-businesses';
import { HttpBusinessesRepository } from './http-businesses-repository';
import { MockBusinessesRepository } from './mock-businesses-repository';

let state: AdminBusinessDetail[] | undefined;

/** Demo businesses of this page load, shared by every demo repository (metrics read them). */
export function mockBusinessesState(): AdminBusinessDetail[] {
  state ??= demoBusinesses();
  return state;
}

/** Demo data or `/v1/admin/businesses`; `actor` signs the demo audit log. */
export function businessesRepository(api: ApiClient, actor: AuditActor): BusinessesRepository {
  if (usesMockData('businesses')) return new MockBusinessesRepository(mockBusinessesState(), mockDelay, actor);
  return new HttpBusinessesRepository(api);
}
