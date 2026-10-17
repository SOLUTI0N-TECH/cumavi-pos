import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { RolesRepository } from '../domain/role';
import { HttpRolesRepository } from './http-roles-repository';
import { MockRolesRepository } from './mock-roles-repository';

/** Demo data or the API, per NEXT_PUBLIC_DATA_SOURCE / NEXT_PUBLIC_MOCK_MODULES. */
export function rolesRepository(api: ApiClient, businessId: string, actorName: string): RolesRepository {
  return usesMockData('roles') ? new MockRolesRepository(businessId, undefined, actorName) : new HttpRolesRepository(api);
}
