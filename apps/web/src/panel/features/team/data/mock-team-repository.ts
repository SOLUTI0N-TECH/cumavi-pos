import { ApiError } from '@cumavi-pos/api-client';

import { formatPhone, normalizePhone } from '@/features/ordering/domain/bolivian-phone';
import { mockDelay } from '@/panel/shared/mock-delay';
import {
  branchesProblem,
  INVITATION_DAYS,
  type Invitation,
  type InvitationInput,
  invitationProblem,
  type Member,
  type MemberPatch,
  type TeamRepository,
} from '../domain/member';
import { logTeamChange, mockTeamState } from './demo-team';

// Demo team with the rules of usuarios.md §4 (USR-R1 to USR-R5); each change
// is written to the demo audit log.

const DAY = 24 * 60 * 60 * 1000;
const error = (status: number, code: string) => new ApiError({ status, code, message: code });
let counter = 0;

export class MockTeamRepository implements TeamRepository {
  constructor(
    private readonly businessId: string,
    private readonly actorName: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async listMembers(): Promise<Member[]> {
    await this.delay();
    return structuredClone(mockTeamState(this.businessId).members).sort(
      (a, b) => Number(b.isOwner) - Number(a.isOwner) || a.name.localeCompare(b.name, 'es'),
    );
  }

  async listInvitations(): Promise<Invitation[]> {
    await this.delay();
    return structuredClone(mockTeamState(this.businessId).invitations).sort((a, b) => b.createdAt.localeCompare(a.createdAt));
  }

  async invite(input: InvitationInput): Promise<Invitation> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    const problem = invitationProblem(input, state.members);
    if (problem === 'alreadyMember') throw error(409, problem);
    if (problem) throw error(422, problem);
    const role = this.role(input.roleId);
    const phone = normalizePhone(input.phone);
    const now = Date.now();
    const invitation: Invitation = {
      id: `invitation-${(counter += 1)}`,
      phone,
      role: { id: role.id, name: role.name },
      allBranches: input.allBranches,
      branchIds: input.allBranches ? [] : [...input.branchIds],
      invitedBy: this.actorName,
      createdAt: new Date(now).toISOString(),
      expiresAt: new Date(now + INVITATION_DAYS * DAY).toISOString(),
    };
    // USR-R3: a new invitation replaces the pending one of the same phone.
    state.invitations = [...state.invitations.filter((candidate) => candidate.phone !== phone), invitation];
    logTeamChange(state, {
      action: 'member.invited',
      actorName: this.actorName,
      target: formatPhone(phone),
      targetPath: 'configuracion/equipo/',
      to: role.name,
    });
    return structuredClone(invitation);
  }

  async revokeInvitation(id: string): Promise<void> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    if (!state.invitations.some((invitation) => invitation.id === id)) throw error(404, 'invitationNotFound');
    state.invitations = state.invitations.filter((invitation) => invitation.id !== id);
  }

  async updateMember(id: string, patch: MemberPatch): Promise<Member> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    const member = this.member(id);
    // USR-R2: the owner keeps every permission and branch.
    if (member.isOwner) throw error(409, 'lastOwnerCannotLeave');
    const access = {
      allBranches: patch.allBranches ?? member.allBranches,
      branchIds: patch.branchIds ?? member.branchIds,
    };
    const problem = branchesProblem(access);
    if (problem) throw error(422, problem);
    if (patch.roleId && patch.roleId !== member.role.id) {
      const role = this.role(patch.roleId);
      logTeamChange(state, {
        action: 'member.role_changed',
        actorName: this.actorName,
        target: member.name,
        targetPath: 'configuracion/equipo/',
        from: member.role.name,
        to: role.name,
      });
      member.role = { id: role.id, name: role.name };
    }
    member.allBranches = access.allBranches;
    member.branchIds = access.allBranches ? [] : [...access.branchIds];
    if (patch.status && patch.status !== member.status) {
      member.status = patch.status;
      logTeamChange(state, {
        action: patch.status === 'suspended' ? 'member.suspended' : 'member.reactivated',
        actorName: this.actorName,
        target: member.name,
        targetPath: 'configuracion/equipo/',
      });
    }
    return structuredClone(member);
  }

  async removeMember(id: string): Promise<void> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    const member = this.member(id);
    if (member.isOwner) throw error(409, 'lastOwnerCannotLeave');
    state.members = state.members.filter((candidate) => candidate.id !== id);
    logTeamChange(state, { action: 'member.removed', actorName: this.actorName, target: member.name, targetPath: null });
  }

  private member(id: string): Member {
    const member = mockTeamState(this.businessId).members.find((candidate) => candidate.id === id);
    if (!member) throw error(404, 'memberNotFound');
    return member;
  }

  private role(id: string) {
    const role = mockTeamState(this.businessId).roles.find((candidate) => candidate.id === id);
    if (!role) throw error(404, 'roleNotFound');
    return role;
  }
}
