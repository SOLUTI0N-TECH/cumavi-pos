import { isValidMobile, normalizePhone } from '@/features/ordering/domain/bolivian-phone';

// Team of the business (docs/modulos/usuarios.md): memberships with a role
// and the branches they can use, and invitations by mobile number.

export type MemberStatus = 'active' | 'suspended';

export interface Member {
  /** Membership id. */
  id: string;
  userId: string;
  name: string;
  /** 8 digits. */
  phone: string;
  role: { id: string; name: string };
  /** USR-R2: every permission and branch, cannot be changed or removed. */
  isOwner: boolean;
  /** USR-R4: every branch, future ones included. */
  allBranches: boolean;
  branchIds: string[];
  status: MemberStatus;
  joinedAt: string;
}

export interface Invitation {
  id: string;
  phone: string;
  role: { id: string; name: string };
  allBranches: boolean;
  branchIds: string[];
  invitedBy: string;
  createdAt: string;
  /** USR-R3: 7 days after it was sent. */
  expiresAt: string;
}

export interface InvitationInput {
  phone: string;
  roleId: string;
  allBranches: boolean;
  branchIds: string[];
}

export interface MemberPatch {
  roleId?: string;
  allBranches?: boolean;
  branchIds?: string[];
  status?: MemberStatus;
}

export interface TeamRepository {
  listMembers(): Promise<Member[]>;
  listInvitations(): Promise<Invitation[]>;
  /** USR-R3: inviting the same phone again replaces the pending invitation. */
  invite(input: InvitationInput): Promise<Invitation>;
  revokeInvitation(id: string): Promise<void>;
  updateMember(id: string, patch: MemberPatch): Promise<Member>;
  removeMember(id: string): Promise<void>;
}

export const INVITATION_DAYS = 7;
const DAY = 24 * 60 * 60 * 1000;

export function isExpired(invitation: Pick<Invitation, 'expiresAt'>, now = Date.now()): boolean {
  return new Date(invitation.expiresAt).getTime() <= now;
}

/** Whole days left before the invitation expires (0 on its last day). */
export function daysLeft(invitation: Pick<Invitation, 'expiresAt'>, now = Date.now()): number {
  return Math.max(0, Math.floor((new Date(invitation.expiresAt).getTime() - now) / DAY));
}

/** USR-R4: every branch, or at least one. */
export function branchesProblem(access: { allBranches: boolean; branchIds: readonly string[] }): 'branchesRequired' | null {
  return access.allBranches || access.branchIds.length > 0 ? null : 'branchesRequired';
}

export type InvitationProblem = 'invalidMobileNumber' | 'alreadyMember' | 'roleRequired' | 'branchesRequired';

/** Checks of the invite form, before asking the server. */
export function invitationProblem(input: InvitationInput, members: readonly Pick<Member, 'phone'>[]): InvitationProblem | null {
  if (!isValidMobile(input.phone)) return 'invalidMobileNumber';
  if (members.some((member) => member.phone === normalizePhone(input.phone))) return 'alreadyMember';
  if (!input.roleId) return 'roleRequired';
  return branchesProblem(input);
}

/**
 * Who can be changed from the panel: never the owner (USR-R2) nor the person
 * using the panel (they would cut their own access).
 */
export function isManageable(member: Pick<Member, 'id' | 'isOwner'>, ownMembershipId: string): boolean {
  return !member.isOwner && member.id !== ownMembershipId;
}
