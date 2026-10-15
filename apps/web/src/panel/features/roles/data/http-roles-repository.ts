import type { ApiClient } from '@cumavi-pos/api-client';

import type { Role, RolesRepository } from '../domain/role';

/** `GET /v1/roles` (needs `member.view`). */
export class HttpRolesRepository implements RolesRepository {
  constructor(private readonly api: ApiClient) {}

  list(): Promise<Role[]> {
    return this.api.get<Role[]>('/roles');
  }
}
