import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/shared/config';
import type { UsersRepository } from '../domain/admin-user';
import { HttpUsersRepository } from './http-users-repository';
import { MockUsersRepository } from './mock-users-repository';

let mock: MockUsersRepository | undefined;

/** Demo data or `/v1/admin/users`, depending on NEXT_PUBLIC_DATA_SOURCE / MOCK_MODULES. */
export function usersRepository(api: ApiClient): UsersRepository {
  if (usesMockData('users')) {
    mock ??= new MockUsersRepository();
    return mock;
  }
  return new HttpUsersRepository(api);
}
