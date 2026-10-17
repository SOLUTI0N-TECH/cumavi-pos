import type { ApiClient } from '@cumavi-pos/api-client';

import type { Invitation, InvitationInput, Member, MemberPatch, TeamRepository } from '../domain/member';

/** `/v1/members*` (B8). Members belong to the business, not to a branch. */
export class HttpTeamRepository implements TeamRepository {
  constructor(private readonly api: ApiClient) {}

  listMembers(): Promise<Member[]> {
    return this.api.get<Member[]>('/members');
  }

  listInvitations(): Promise<Invitation[]> {
    return this.api.get<Invitation[]>('/members/invitations');
  }

  invite(input: InvitationInput): Promise<Invitation> {
    return this.api.post<Invitation>('/members/invitations', input);
  }

  async revokeInvitation(id: string): Promise<void> {
    await this.api.delete(`/members/invitations/${encodeURIComponent(id)}`);
  }

  updateMember(id: string, patch: MemberPatch): Promise<Member> {
    return this.api.patch<Member>(`/members/${encodeURIComponent(id)}`, patch);
  }

  async removeMember(id: string): Promise<void> {
    await this.api.delete(`/members/${encodeURIComponent(id)}`);
  }
}
