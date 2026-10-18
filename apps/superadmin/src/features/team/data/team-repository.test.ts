import { beforeEach, describe, expect, it } from 'vitest';

import { mockAdminAuditLog, resetMockAdminAudit } from '@/features/audit/data/demo-audit';
import { demoUsers } from '@/features/users/data/mock-users-repository';
import { normalizeIdentifier } from '../domain/superadmin';
import { demoTeam, MockTeamRepository } from './mock-team-repository';

const noDelay = async () => {};
const ana = { id: 'admin-1', name: 'Ana Vargas' };
const luis = { id: 'admin-2', name: 'Luis Torrez' };

let users = demoUsers();
let state = demoTeam();
const team = (actor = ana) => new MockTeamRepository(state, users, actor, noDelay);

beforeEach(() => {
  users = demoUsers();
  state = demoTeam();
  resetMockAdminAudit();
});

describe('MockTeamRepository', () => {
  it('adds an existing account by phone or email, once, and logs it', async () => {
    const added = await team().addMember({ identifier: '7654 3211', roleId: 'super-role-sales' });
    expect(added).toMatchObject({ userId: 'user-76543211', role: { name: 'Ventas' }, addedBy: 'Ana Vargas' });
    await expect(team().addMember({ identifier: '76543211', roleId: 'super-role-sales' })).rejects.toMatchObject({ code: 'alreadySuperadmin' });
    await expect(team().addMember({ identifier: 'nadie@cumavi.test', roleId: 'super-role-sales' })).rejects.toMatchObject({ code: 'userNotFound' });
    await expect(team().addMember({ identifier: '79900112', roleId: 'super-role-sales' })).rejects.toMatchObject({ code: 'accountInactive' });
    expect(mockAdminAuditLog().at(-1)).toMatchObject({ action: 'superadmin.added', targetName: 'Carla Mamani', to: 'Ventas' });
  });

  it('never changes yourself nor leaves the team without a platform administrator', async () => {
    await expect(team().changeRole('admin-1', 'super-role-support')).rejects.toMatchObject({ code: 'cannotChangeSelf' });
    // Luis (support) cannot demote the only administrator.
    await expect(team(luis).changeRole('admin-1', 'super-role-support')).rejects.toMatchObject({ code: 'lastPlatformAdmin' });
    await expect(team(luis).removeMember('admin-1')).rejects.toMatchObject({ code: 'lastPlatformAdmin' });
    const promoted = await team().changeRole('admin-2', 'super-role-admin');
    expect(promoted.role.name).toBe('Administrador de plataforma');
    await team(luis).changeRole('admin-1', 'super-role-finance');
    expect(mockAdminAuditLog().at(-1)).toMatchObject({ action: 'superadmin.role_changed', from: 'Administrador de plataforma', to: 'Finanzas' });
  });

  it('counts the members of each role', async () => {
    const roles = await team().listRoles();
    expect(roles.find((role) => role.id === 'super-role-admin')?.memberCount).toBe(1);
    expect(roles.find((role) => role.id === 'super-role-finance')?.memberCount).toBe(0);
  });
});

describe('normalizeIdentifier', () => {
  it('reads Bolivian mobiles and emails', () => {
    expect(normalizeIdentifier('+591 7654-3210')).toEqual({ phone: '+59176543210' });
    expect(normalizeIdentifier(' Ana@Cumavi.test ')).toEqual({ email: 'ana@cumavi.test' });
    expect(normalizeIdentifier('2245678')).toBeNull();
  });
});
