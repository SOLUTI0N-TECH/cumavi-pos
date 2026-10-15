import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/shared/config';
import type { BusinessesRepository } from '../domain/admin-business';
import { HttpBusinessesRepository } from './http-businesses-repository';
import { MockBusinessesRepository } from './mock-businesses-repository';

let mock: MockBusinessesRepository | undefined;

/** Demo data or `/v1/admin/businesses`, depending on NEXT_PUBLIC_DATA_SOURCE / MOCK_MODULES. */
export function businessesRepository(api: ApiClient): BusinessesRepository {
  if (usesMockData('businesses')) {
    mock ??= new MockBusinessesRepository();
    return mock;
  }
  return new HttpBusinessesRepository(api);
}
