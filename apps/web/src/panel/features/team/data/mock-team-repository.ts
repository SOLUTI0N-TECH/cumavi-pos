import { ApiError } from '@cumavi-pos/api-client';

import { mockDelay } from '@/panel/shared/mock-delay';
import {
  branchesProblem,
  type Member,
  type MemberPatch,
  type NewMember,
  type NewMemberInput,
  newMemberProblem,
  type TeamRepository,
} from '../domain/member';
import { logTeamChange, mockTeamState } from './demo-team';

// Demo team with the rules of usuarios.md §4 (USR-R1 to USR-R5); each change
// is written to the demo audit log.

const error = (status: number, code: string) => new ApiError({ status, code, message: code });
let counter = 0;

/** A readable demo password, like the backend's temporary ones. */
function temporaryPassword(): string {
  return `Cumavi-${Math.floor(1000 + Math.random() * 9000)}`;
}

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

  async addMember(input: NewMemberInput): Promise<NewMember> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    const problem = newMemberProblem(input, state.members);
    if (problem === 'alreadyMember') throw error(409, 'businessAlreadyRegistered');
    if (problem) throw error(422, problem);
    const role = this.role(input.roleId);
    const id = `membership-new-${(counter += 1)}`;
    const member: Member = {
      id,
      userId: `user-new-${counter}`,
      name: input.name.trim(),
      email: input.email.trim().toLowerCase(),
      phone: null,
      role: { id: role.id, name: role.name },
      isOwner: false,
      allBranches: input.allBranches,
      branchIds: input.allBranches ? [] : [...input.branchIds],
      status: 'active',
      joinedAt: new Date().toISOString(),
    };
    state.members = [...state.members, member];
    logTeamChange(state, {
      action: 'member.invited',
      actorName: this.actorName,
      target: member.name,
      targetPath: 'configuracion/equipo/',
      to: role.name,
    });
    return { member: structuredClone(member), temporaryPassword: temporaryPassword() };
  }

  async resetPassword(id: string): Promise<string> {
    await this.delay();
    const member = this.member(id);
    if (member.isOwner) throw error(409, 'lastOwnerCannotLeave');
    return temporaryPassword();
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
