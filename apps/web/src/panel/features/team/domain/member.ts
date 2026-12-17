// Team of the business (docs/modulos/usuarios.md): memberships with a role
// and the branches they can use. People join with their email and a temporary
// password the owner shares with them.

export type MemberStatus = 'active' | 'suspended';

export interface Member {
  /** Membership id. */
  id: string;
  userId: string;
  name: string;
  /** Sign-in email. */
  email: string | null;
  /** 8 digits, when the person gave one. */
  phone: string | null;
  role: { id: string; name: string };
  /** USR-R2: every permission and branch, cannot be changed or removed. */
  isOwner: boolean;
  /** USR-R4: every branch, future ones included. */
  allBranches: boolean;
  branchIds: string[];
  status: MemberStatus;
  joinedAt: string;
}

/** Someone added to the team: a new account gets a temporary password. */
export interface NewMemberInput {
  name: string;
  email: string;
  roleId: string;
  allBranches: boolean;
  branchIds: string[];
}

export interface NewMember {
  member: Member;
  /** Null when the person already had a CUMAVI account (they keep their password). */
  temporaryPassword: string | null;
}

export interface MemberPatch {
  roleId?: string;
  allBranches?: boolean;
  branchIds?: string[];
  status?: MemberStatus;
}

export interface TeamRepository {
  listMembers(): Promise<Member[]>;
  /** Creates the membership (and the account, with a temporary password, if the email is new). */
  addMember(input: NewMemberInput): Promise<NewMember>;
  /** A new temporary password; the person must change it when signing in. */
  resetPassword(id: string): Promise<string>;
  updateMember(id: string, patch: MemberPatch): Promise<Member>;
  removeMember(id: string): Promise<void>;
}

/** USR-R4: every branch, or at least one. */
export function branchesProblem(access: { allBranches: boolean; branchIds: readonly string[] }): 'branchesRequired' | null {
  return access.allBranches || access.branchIds.length > 0 ? null : 'branchesRequired';
}

export type NewMemberProblem = 'nameRequired' | 'invalidEmail' | 'alreadyMember' | 'roleRequired' | 'branchesRequired';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** Checks of the add form, before asking the server. */
export function newMemberProblem(input: NewMemberInput, members: readonly Pick<Member, 'email'>[]): NewMemberProblem | null {
  if (input.name.trim().length < 3) return 'nameRequired';
  const email = input.email.trim().toLowerCase();
  if (!EMAIL.test(email)) return 'invalidEmail';
  if (members.some((member) => member.email?.toLowerCase() === email)) return 'alreadyMember';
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
