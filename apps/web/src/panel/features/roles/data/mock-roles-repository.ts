import { ApiError } from '@cumavi-pos/api-client';

import { logTeamChange, mockTeamState } from '@/panel/features/team/data/demo-team';
import { mockDelay } from '@/panel/shared/mock-delay';
import { deleteBlocker, type Role, type RoleInput, roleProblem, type RolesRepository, sortPermissions } from '../domain/role';

// Demo roles of a business (shared with Equipo, which counts their members),
// with the rules of roles.md §4.

const error = (status: number, code: string) => new ApiError({ status, code, message: code });
let counter = 0;

export class MockRolesRepository implements RolesRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
    private readonly actorName = 'Valeria Quispe',
  ) {}

  async list(): Promise<Role[]> {
    await this.delay();
    const { roles } = mockTeamState(this.businessId);
    return roles.map((role) => this.withCount(role.id));
  }

  async create(input: RoleInput): Promise<Role> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    this.assert(input);
    const role = {
      id: `role-${(counter += 1)}`,
      name: input.name.trim(),
      description: input.description?.trim() || null,
      templateKey: null,
      isSystem: false,
      permissionKeys: sortPermissions(input.permissionKeys),
    };
    state.roles.push(role);
    logTeamChange(state, {
      action: 'role.created',
      actorName: this.actorName,
      target: role.name,
      targetPath: `configuracion/roles/${role.id}/`,
    });
    return this.withCount(role.id);
  }

  async update(id: string, patch: Partial<RoleInput>): Promise<Role> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    const role = this.find(id);
    const next = {
      name: patch.name ?? role.name,
      description: patch.description === undefined ? role.description : patch.description,
      permissionKeys: patch.permissionKeys ?? role.permissionKeys,
    };
    this.assert(next, id);
    Object.assign(role, {
      name: next.name.trim(),
      description: next.description?.trim() || null,
      permissionKeys: sortPermissions(next.permissionKeys),
    });
    // Members keep the role's current name.
    for (const member of state.members) if (member.role.id === id) member.role = { id, name: role.name };
    logTeamChange(state, {
      action: 'role.updated',
      actorName: this.actorName,
      target: role.name,
      targetPath: `configuracion/roles/${id}/`,
    });
    return this.withCount(id);
  }

  async remove(id: string): Promise<void> {
    await this.delay();
    const state = mockTeamState(this.businessId);
    const role = this.withCount(id);
    const blocker = deleteBlocker(role);
    if (blocker) throw error(409, blocker);
    state.roles = state.roles.filter((candidate) => candidate.id !== id);
    logTeamChange(state, { action: 'role.deleted', actorName: this.actorName, target: role.name, targetPath: null });
  }

  private find(id: string) {
    const role = mockTeamState(this.businessId).roles.find((candidate) => candidate.id === id);
    if (!role) throw error(404, 'roleNotFound');
    return role;
  }

  /** Members of the role that still belong to the business (suspended ones included). */
  private withCount(id: string): Role {
    const role = this.find(id);
    const memberCount = mockTeamState(this.businessId).members.filter((member) => member.role.id === id).length;
    return { ...structuredClone(role), memberCount };
  }

  private assert(input: RoleInput, exceptId?: string): void {
    const problem = roleProblem(mockTeamState(this.businessId).roles, input, exceptId);
    if (problem === 'roleNameTaken') throw error(409, problem);
    if (problem) throw error(422, problem);
  }
}
