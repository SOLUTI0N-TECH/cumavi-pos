import type { ApiClient } from '@cumavi-pos/api-client';

import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { usesMockData } from '@/shared/config';
import { mockDelay } from '@/shared/search';
import type { AdminUser, UsersRepository } from '../domain/admin-user';
import { HttpUsersRepository } from './http-users-repository';
import { demoUsers, MockUsersRepository } from './mock-users-repository';

let state: AdminUser[] | undefined;
const extras = new Map();

/** Demo accounts of this page load, shared by the demo repositories (team and metrics read them). */
export function mockUsersState(): AdminUser[] {
  state ??= demoUsers();
  return state;
}

/** Demo data or `/v1/admin/users`; `actor` signs the demo audit log. */
export function usersRepository(api: ApiClient, actor: AuditActor): UsersRepository {
  if (usesMockData('users')) return new MockUsersRepository(mockUsersState(), mockDelay, actor, extras);
  return new HttpUsersRepository(api);
}
