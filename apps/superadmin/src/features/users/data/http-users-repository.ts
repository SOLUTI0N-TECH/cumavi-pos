import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type { AdminUser, AdminUserDetail, UserQuery, UsersRepository } from '../domain/admin-user';

/** `/v1/admin/users` (docs/modulos/plataforma.md §7). */
export class HttpUsersRepository implements UsersRepository {
  constructor(private readonly api: ApiClient) {}

  list({ q, status, page, limit }: UserQuery): Promise<Page<AdminUser>> {
    return this.api.get<Page<AdminUser>>('/admin/users', { query: { q, status, page, limit } });
  }

  get(id: string): Promise<AdminUserDetail> {
    // Proposed BP5: identities, memberships, devices and open sessions.
    return this.api.get<AdminUserDetail>(`/admin/users/${encodeURIComponent(id)}`);
  }

  async setActive(id: string, isActive: boolean, reason?: string): Promise<void> {
    await this.api.patch(`/admin/users/${encodeURIComponent(id)}`, { isActive, reason });
  }

  async signOutAll(id: string, reason: string): Promise<void> {
    await this.api.post(`/admin/users/${encodeURIComponent(id)}/sign-out-all`, { reason });
  }
}
