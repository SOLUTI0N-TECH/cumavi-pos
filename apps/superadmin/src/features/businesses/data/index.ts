import type { ApiClient } from '@cumavi-pos/api-client';

import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { usesMockData } from '@/shared/config';
import { mockDelay } from '@/shared/search';
import type { AdminBusinessDetail, BusinessesFeatures, BusinessesRepository } from '../domain/admin-business';
import type { BusinessNote } from '../domain/registration';
import { demoBusinesses } from './demo-businesses';
import { HttpBusinessesRepository } from './http-businesses-repository';
import { MockBusinessesRepository } from './mock-businesses-repository';

let state: AdminBusinessDetail[] | undefined;
let notes: Map<string, BusinessNote[]> | undefined;

/** Demo businesses of this page load, shared by every demo repository (metrics read them). */
export function mockBusinessesState(): AdminBusinessDetail[] {
  state ??= demoBusinesses();
  return state;
}

/** What the screens show: everything with the demo, what `/v1/admin/businesses` has on the API. */
export function businessesFeatures(): BusinessesFeatures {
  const demo = usesMockData('businesses');
  return { metrics: demo, filters: demo, branches: demo, notes: demo };
}

/** Demo data or `/v1/admin/businesses`; `actor` signs the demo audit log. */
export function businessesRepository(api: ApiClient, actor: AuditActor): BusinessesRepository {
  if (usesMockData('businesses')) {
    // The notes live as long as the businesses: undefined makes the repository seed them once.
    const repository = new MockBusinessesRepository(mockBusinessesState(), mockDelay, actor, notes);
    notes ??= repository.notesState();
    return repository;
  }
  return new HttpBusinessesRepository(api);
}
