import type { ApiClient } from '@cumavi-pos/api-client';

import type { Member, MemberPatch, NewMember, NewMemberInput, TeamRepository } from '../domain/member';

/** A member as `/v1/members` returns it. */
interface ApiMember {
  id: string;
  userId: string;
  displayName: string;
  email: string | null;
  /** E.164 (`+591…`). */
  phone: string | null;
  isOwner: boolean;
  status: Member['status'];
  role: { id: string; name: string };
  allBranches: boolean;
  branches: { id: string }[];
  joinedAt: string;
}

export function memberFromApi(member: ApiMember): Member {
  return {
    id: member.id,
    userId: member.userId,
    name: member.displayName,
    email: member.email,
    phone: member.phone ? member.phone.replace(/^\+591/, '') : null,
    role: { id: member.role.id, name: member.role.name },
    isOwner: member.isOwner,
    allBranches: member.allBranches,
    branchIds: member.branches.map((branch) => branch.id),
    status: member.status,
    joinedAt: member.joinedAt,
  };
}

/** `/v1/members` (B8): people join with an email and a temporary password. */
export class HttpTeamRepository implements TeamRepository {
  constructor(private readonly api: ApiClient) {}

  async listMembers(): Promise<Member[]> {
    return (await this.api.get<ApiMember[]>('/members')).map(memberFromApi);
  }

  async addMember({ name, email, roleId, allBranches, branchIds }: NewMemberInput): Promise<NewMember> {
    const created = await this.api.post<{ member: ApiMember; temporaryPassword: string | null }>('/members', {
      displayName: name.trim(),
      email: email.trim(),
      roleId,
      allBranches,
      ...(!allBranches && { branchIds }),
    });
    return { member: memberFromApi(created.member), temporaryPassword: created.temporaryPassword };
  }

  async resetPassword(id: string): Promise<string> {
    const { temporaryPassword } = await this.api.post<{ temporaryPassword: string }>(`/members/${encodeURIComponent(id)}/reset-password`);
    return temporaryPassword;
  }

  async updateMember(id: string, patch: MemberPatch): Promise<Member> {
    return memberFromApi(await this.api.patch<ApiMember>(`/members/${encodeURIComponent(id)}`, patch));
  }

  async removeMember(id: string): Promise<void> {
    await this.api.delete(`/members/${encodeURIComponent(id)}`);
  }
}
