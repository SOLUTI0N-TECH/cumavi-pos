import type { Membership } from '@cumavi-pos/api-client';
import { describe, expect, it } from 'vitest';

import { can, canAny, canUseBranch, findMembership, resolveActiveBranch, usableBranches } from './permissions';

const C1 = { id: 'c1', name: 'Sopocachi', code: 'C1' };
const C2 = { id: 'c2', name: 'Miraflores', code: 'C2' };

function member(overrides: Partial<Membership> = {}): Membership {
  return {
    id: 'm1',
    business: { id: 'b1', slug: 'illimani-store', name: 'Illimani Store', status: 'active' },
    role: { id: 'r1', name: 'Cajero / Vendedor' },
    permissions: ['sale.create', 'sale.view_own', 'customer.view'],
    branches: [C1],
    isOwner: false,
    ...overrides,
  };
}

describe('can', () => {
  it('gives the owner every permission (ROL-R3)', () => {
    const owner = member({ isOwner: true, permissions: [] });
    expect(can(owner, 'report.financial')).toBe(true);
    expect(can(owner, 'sale.cancel', 'c2')).toBe(true);
  });

  it('needs the permission in the role', () => {
    expect(can(member(), 'sale.create')).toBe(true);
    expect(can(member(), 'sale.cancel')).toBe(false);
  });

  it('checks the branch only for branch-scoped permissions (ROL-R2)', () => {
    expect(can(member(), 'sale.create', 'c1')).toBe(true);
    expect(can(member(), 'sale.create', 'c2')).toBe(false);
    expect(can(member(), 'customer.view', 'c2')).toBe(true);
  });

  it('treats "all branches" members as allowed in any branch', () => {
    expect(can(member({ allBranches: true }), 'sale.create', 'c2')).toBe(true);
  });
});

describe('canAny', () => {
  it('accepts an empty list as "any member"', () => {
    expect(canAny(member(), [])).toBe(true);
    expect(canAny(member(), ['report.sales', 'sale.view_own'])).toBe(true);
    expect(canAny(member(), ['report.sales', 'report.financial'])).toBe(false);
  });
});

describe('resolveActiveBranch', () => {
  it('keeps the remembered branch while it is in the list', () => {
    expect(resolveActiveBranch([C1, C2], 'c2')).toEqual(C2);
    expect(resolveActiveBranch([C1, C2], 'gone')).toEqual(C1);
    expect(resolveActiveBranch([], null)).toBeNull();
  });

  it('keeps only the branches the member may use', () => {
    expect(usableBranches(member(), [C1, C2])).toEqual([C1]);
    expect(usableBranches(member({ allBranches: true }), [C1, C2])).toEqual([C1, C2]);
  });

  it('knows which branches a member may use', () => {
    expect(canUseBranch(member(), 'c1')).toBe(true);
    expect(canUseBranch(member(), 'c2')).toBe(false);
  });
});

describe('findMembership', () => {
  it('finds the business by slug', () => {
    expect(findMembership([member()], 'illimani-store')?.id).toBe('m1');
    expect(findMembership([member()], 'otra')).toBeNull();
  });
});
