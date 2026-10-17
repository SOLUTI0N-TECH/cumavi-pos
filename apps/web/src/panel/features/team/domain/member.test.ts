import { beforeEach, describe, expect, it } from 'vitest';

import { MockAuditRepository } from '@/panel/features/audit/data/mock-audit-repository';
import { actionsOf, groupOf } from '@/panel/features/audit/domain/audit';
import { resetMockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import { MockRolesRepository } from '@/panel/features/roles/data/mock-roles-repository';
import { deleteBlocker, roleProblem } from '@/panel/features/roles/domain/role';
import { mockSalesState, resetMockSales } from '@/panel/features/sales/data/demo-sales';
import { MockTeamRepository } from '../data/mock-team-repository';
import { resetMockTeam } from '../data/demo-team';
import { branchesProblem, daysLeft, invitationProblem, isExpired, isManageable } from './member';

const BUSINESS = 'business-illimani';
const noDelay = async () => {};
const team = () => new MockTeamRepository(BUSINESS, 'Valeria Quispe', noDelay);
const roles = () => new MockRolesRepository(BUSINESS, noDelay, 'Valeria Quispe');

describe('team rules', () => {
  it('checks invitations and branch access (USR-R3, USR-R4)', () => {
    const members = [{ phone: '76543211' }];
    const input = { phone: '7112 2334', roleId: 'r', allBranches: false, branchIds: ['c1'] };
    expect(invitationProblem(input, members)).toBeNull();
    expect(invitationProblem({ ...input, phone: '2412345' }, members)).toBe('invalidMobileNumber');
    expect(invitationProblem({ ...input, phone: '+591 76543211' }, members)).toBe('alreadyMember');
    expect(invitationProblem({ ...input, branchIds: [] }, members)).toBe('branchesRequired');
    expect(branchesProblem({ allBranches: true, branchIds: [] })).toBeNull();
  });

  it('counts the days of an invitation', () => {
    const now = Date.parse('2026-10-17T12:00:00Z');
    expect(daysLeft({ expiresAt: '2026-10-22T13:00:00Z' }, now)).toBe(5);
    expect(isExpired({ expiresAt: '2026-10-17T11:00:00Z' }, now)).toBe(true);
  });

  it('never lets the panel change the owner or the person using it (USR-R2)', () => {
    expect(isManageable({ id: 'm1', isOwner: true }, 'm2')).toBe(false);
    expect(isManageable({ id: 'm2', isOwner: false }, 'm2')).toBe(false);
    expect(isManageable({ id: 'm3', isOwner: false }, 'm2')).toBe(true);
  });

  it('validates roles (ROL-R4, ROL-R5)', () => {
    const existing = [{ id: 'a', name: 'Cajero / Vendedor' }];
    expect(roleProblem(existing, { name: 'cajero / vendedor', description: null, permissionKeys: ['sale.create'] })).toBe('roleNameTaken');
    expect(roleProblem(existing, { name: 'Vendedor de piso', description: null, permissionKeys: [] })).toBe('rolePermissionsRequired');
    expect(deleteBlocker({ isSystem: true, memberCount: 0 })).toBe('systemRoleCannotBeDeleted');
    expect(deleteBlocker({ isSystem: false, memberCount: 2 })).toBe('roleInUse');
  });

  it('groups audit actions', () => {
    expect(groupOf('sale.cancelled')).toBe('sales');
    expect(actionsOf('cash')).toEqual(['cash.closed_with_difference']);
  });
});

describe('demo team, roles and audit', () => {
  beforeEach(() => {
    resetMockTeam(BUSINESS);
    resetMockPaymentMethods(BUSINESS);
    resetMockSales(BUSINESS);
  });

  it('invites, replaces a pending invitation and keeps the owner untouchable', async () => {
    const before = await team().listInvitations();
    await team().invite({ phone: '71122334', roleId: 'illimani-role-stock', allBranches: true, branchIds: [] });
    const after = await team().listInvitations();
    expect(after).toHaveLength(before.length);
    expect(after.find((invitation) => invitation.phone === '71122334')?.role.name).toBe('Almacén');
    await expect(team().updateMember('membership-owner', { status: 'suspended' })).rejects.toMatchObject({
      code: 'lastOwnerCannotLeave',
    });
    await expect(team().invite({ phone: '76543212', roleId: 'illimani-role-stock', allBranches: true, branchIds: [] })).rejects.toMatchObject({
      code: 'alreadyMember',
    });
  });

  it('counts members per role and protects roles in use', async () => {
    const list = await roles().list();
    expect(list.find((role) => role.templateKey === 'cashier')?.memberCount).toBe(2);
    const created = await roles().create({ name: 'Vendedor de piso', description: null, permissionKeys: ['sale.create', 'product.view'] });
    await team().updateMember('membership-cashier', { roleId: created.id });
    await expect(roles().remove(created.id)).rejects.toMatchObject({ code: 'roleInUse' });
    await expect(roles().remove('illimani-role-stock')).rejects.toMatchObject({ code: 'systemRoleCannotBeDeleted' });
    const members = await team().listMembers();
    expect(members.find((member) => member.id === 'membership-cashier')?.role.name).toBe('Vendedor de piso');
  });

  it('logs team changes next to voids, adjustments and cash differences', async () => {
    await team().updateMember('membership-stock', { status: 'suspended' });
    const { items } = await new MockAuditRepository(BUSINESS, noDelay).list({ limit: 500 });
    expect(items[0]).toMatchObject({ action: 'member.suspended', target: 'Rosa Condori', actorName: 'Valeria Quispe' });
    const voids = mockSalesState(BUSINESS).filter((sale) => sale.status === 'cancelled').length;
    expect(items.filter((entry) => entry.action === 'sale.cancelled')).toHaveLength(voids);
    expect(items.some((entry) => entry.action === 'stock.adjusted')).toBe(true);
    const cash = await new MockAuditRepository(BUSINESS, noDelay).list({ group: 'cash', limit: 500 });
    expect(cash.items.every((entry) => entry.amount !== 0)).toBe(true);
  });
});
