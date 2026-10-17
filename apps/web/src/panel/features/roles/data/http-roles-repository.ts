import type { ApiClient } from '@cumavi-pos/api-client';

import type { Role, RoleInput, RolesRepository } from '../domain/role';

/** `/v1/roles`: listing needs `member.view`, changes need `role.manage`. */
export class HttpRolesRepository implements RolesRepository {
  constructor(private readonly api: ApiClient) {}

  list(): Promise<Role[]> {
    return this.api.get<Role[]>('/roles');
  }

  create(input: RoleInput): Promise<Role> {
    return this.api.post<Role>('/roles', input);
  }

  update(id: string, patch: Partial<RoleInput>): Promise<Role> {
    return this.api.patch<Role>(`/roles/${encodeURIComponent(id)}`, patch);
  }

  async remove(id: string): Promise<void> {
    await this.api.delete(`/roles/${encodeURIComponent(id)}`);
  }
}
