import { ApiError } from '@cumavi-pos/api-client';

import { recordAdminAudit } from '@/features/audit/data/demo-audit';
import type { AuditActor } from '@/features/audit/domain/admin-audit';
import { PLATFORM_PERMISSIONS } from '@/features/session/domain/admin-session';
import type { AdminUser } from '@/features/users/domain/admin-user';
import { mockDelay } from '@/shared/search';
import {
  type AddMemberInput,
  normalizeIdentifier,
  type PlatformRole,
  type TeamMember,
  teamChangeProblem,
  type TeamRepository,
} from '../domain/superadmin';

// Demo Cumavi team: the two demo superadmins (session/data/mock-auth-repository.ts)
// and the platform role templates. Changing a demo admin's role does not change
// what that account can do when signing in (the demo sessions are fixed).

type StoredRole = Omit<PlatformRole, 'memberCount'>;

const ROLES: StoredRole[] = [
  {
    id: 'super-role-admin',
    name: 'Administrador de plataforma',
    description: 'Todo, incluido el equipo de CUMAVI.',
    permissions: [...PLATFORM_PERMISSIONS],
  },
  {
    id: 'super-role-support',
    name: 'Soporte',
    description: 'Ayuda a negocios y usuarios; no suspende ni cobra.',
    permissions: ['platform.businesses.view', 'platform.users.view', 'platform.metrics.view', 'platform.audit.view', 'platform.subscriptions.view'],
  },
  {
    id: 'super-role-sales',
    name: 'Ventas',
    description: 'Da de alta negocios y los acompaña.',
    permissions: [
      'platform.businesses.view',
      'platform.businesses.manage',
      'platform.businesses.create',
      'platform.users.view',
      'platform.metrics.view',
    ],
  },
  {
    id: 'super-role-finance',
    name: 'Finanzas',
    description: 'Planes, suscripciones y cobros.',
    permissions: [
      'platform.businesses.view',
      'platform.metrics.view',
      'platform.audit.view',
      'platform.plans.manage',
      'platform.subscriptions.view',
      'platform.subscriptions.manage',
    ],
  },
];

interface StoredMember {
  userId: string;
  roleId: string;
  addedAt: string;
  addedBy: string | null;
}

export interface TeamState {
  members: StoredMember[];
}

export function demoTeam(): TeamState {
  return {
    members: [
      { userId: 'admin-1', roleId: 'super-role-admin', addedAt: '2026-09-20T12:00:00Z', addedBy: null },
      { userId: 'admin-2', roleId: 'super-role-support', addedAt: '2026-09-20T12:05:00Z', addedBy: 'Ana Vargas' },
    ],
  };
}

const error = (status: number, code: string) => new ApiError({ status, code, message: code });

export class MockTeamRepository implements TeamRepository {
  constructor(
    private readonly state: TeamState,
    /** Accounts of the platform (the users demo), to find people by phone or email. */
    private readonly users: AdminUser[],
    private readonly actor: AuditActor | null,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async listMembers(): Promise<TeamMember[]> {
    await this.delay();
    return this.members().sort((a, b) => a.name.localeCompare(b.name, 'es'));
  }

  async listRoles(): Promise<PlatformRole[]> {
    await this.delay();
    return ROLES.map((role) => ({
      ...role,
      permissions: [...role.permissions],
      memberCount: this.state.members.filter((member) => member.roleId === role.id).length,
    }));
  }

  async addMember(input: AddMemberInput): Promise<TeamMember> {
    await this.delay();
    const role = this.role(input.roleId);
    const identifier = normalizeIdentifier(input.identifier);
    if (!identifier) throw error(422, 'invalidIdentifier');
    const user = this.users.find((candidate) =>
      'phone' in identifier ? candidate.phone === identifier.phone : candidate.email?.toLowerCase() === identifier.email,
    );
    if (!user) throw error(404, 'userNotFound');
    if (!user.isActive) throw error(409, 'accountInactive');
    if (this.state.members.some((member) => member.userId === user.id)) throw error(409, 'alreadySuperadmin');
    this.state.members.push({ userId: user.id, roleId: role.id, addedAt: new Date().toISOString(), addedBy: this.actor?.name ?? null });
    recordAdminAudit(this.actor, { action: 'superadmin.added', targetType: 'user', targetId: user.id, targetName: user.displayName, to: role.name });
    return this.member(user.id);
  }

  async changeRole(userId: string, roleId: string): Promise<TeamMember> {
    await this.delay();
    const role = this.role(roleId);
    const stored = this.find(userId);
    this.check(userId, roleId);
    const before = this.role(stored.roleId).name;
    stored.roleId = role.id;
    const member = this.member(userId);
    recordAdminAudit(this.actor, {
      action: 'superadmin.role_changed',
      targetType: 'user',
      targetId: userId,
      targetName: member.name,
      from: before,
      to: role.name,
    });
    return member;
  }

  async removeMember(userId: string): Promise<void> {
    await this.delay();
    this.find(userId);
    this.check(userId);
    const member = this.member(userId);
    this.state.members = this.state.members.filter((candidate) => candidate.userId !== userId);
    recordAdminAudit(this.actor, {
      action: 'superadmin.removed',
      targetType: 'user',
      targetId: userId,
      targetName: member.name,
      from: member.role.name,
    });
  }

  private check(userId: string, roleId?: string): void {
    const problem = teamChangeProblem(
      this.members(),
      ROLES.map((role) => ({ ...role, memberCount: 0 })),
      { userId, actorId: this.actor?.id ?? '', roleId },
    );
    if (problem) throw error(409, problem);
  }

  private role(id: string): StoredRole {
    const role = ROLES.find((candidate) => candidate.id === id);
    if (!role) throw error(404, 'roleNotFound');
    return role;
  }

  private find(userId: string): StoredMember {
    const member = this.state.members.find((candidate) => candidate.userId === userId);
    if (!member) throw error(404, 'memberNotFound');
    return member;
  }

  private members(): TeamMember[] {
    return this.state.members.map((member) => this.member(member.userId));
  }

  private member(userId: string): TeamMember {
    const stored = this.find(userId);
    const user = this.users.find((candidate) => candidate.id === userId);
    const role = this.role(stored.roleId);
    return {
      userId,
      name: user?.displayName ?? userId,
      phone: user?.phone ?? null,
      email: user?.email ?? null,
      role: { id: role.id, name: role.name },
      isActive: user?.isActive ?? false,
      addedAt: stored.addedAt,
      addedBy: stored.addedBy,
      lastLoginAt: user?.lastLoginAt ?? null,
    };
  }
}
