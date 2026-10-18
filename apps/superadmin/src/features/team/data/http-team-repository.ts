import type { ApiClient } from '@cumavi-pos/api-client';

import type { AddMemberInput, PlatformRole, TeamMember, TeamRepository } from '../domain/superadmin';

/** `/v1/admin/superadmins` and `/v1/admin/roles` (proposed BP10). */
export class HttpTeamRepository implements TeamRepository {
  constructor(private readonly api: ApiClient) {}

  listMembers(): Promise<TeamMember[]> {
    return this.api.get<TeamMember[]>('/admin/superadmins');
  }

  listRoles(): Promise<PlatformRole[]> {
    return this.api.get<PlatformRole[]>('/admin/roles');
  }

  addMember(input: AddMemberInput): Promise<TeamMember> {
    return this.api.post<TeamMember>('/admin/superadmins', input);
  }

  changeRole(userId: string, roleId: string): Promise<TeamMember> {
    return this.api.patch<TeamMember>(`/admin/superadmins/${encodeURIComponent(userId)}`, { roleId });
  }

  async removeMember(userId: string): Promise<void> {
    await this.api.delete(`/admin/superadmins/${encodeURIComponent(userId)}`);
  }
}
