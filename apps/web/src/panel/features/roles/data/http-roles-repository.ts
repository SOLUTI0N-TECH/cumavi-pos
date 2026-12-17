import type { ApiClient } from '@cumavi-pos/api-client';

import type { Role, RoleInput, RolesRepository, RoleTemplate } from '../domain/role';

/** A role as `/v1/roles` returns it: the permission keys come as `permissions`. */
export interface ApiRole {
  id: string;
  name: string;
  description: string | null;
  templateKey: RoleTemplate | null;
  isSystem: boolean;
  permissions: string[];
  memberCount: number;
}

export function roleFromApi(role: ApiRole): Role {
  return {
    id: role.id,
    name: role.name,
    description: role.description,
    templateKey: role.templateKey,
    isSystem: role.isSystem,
    permissionKeys: role.permissions,
    memberCount: role.memberCount,
  };
}

/** `/v1/roles`: listing needs `member.view`, changes need `role.manage`. */
export class HttpRolesRepository implements RolesRepository {
  constructor(private readonly api: ApiClient) {}

  async list(): Promise<Role[]> {
    return (await this.api.get<ApiRole[]>('/roles')).map(roleFromApi);
  }

  async create(input: RoleInput): Promise<Role> {
    return roleFromApi(await this.api.post<ApiRole>('/roles', input));
  }

  async update(id: string, patch: Partial<RoleInput>): Promise<Role> {
    return roleFromApi(await this.api.patch<ApiRole>(`/roles/${encodeURIComponent(id)}`, patch));
  }

  async remove(id: string): Promise<void> {
    await this.api.delete(`/roles/${encodeURIComponent(id)}`);
  }
}
