import {
  ALL_PERMISSION_KEYS,
  PERMISSION_CATALOG,
  ROLE_TEMPLATES,
} from './permission-catalog';

describe('permission catalog', () => {
  it('has unique resource.action keys', () => {
    expect(new Set(ALL_PERMISSION_KEYS).size).toBe(ALL_PERMISSION_KEYS.length);
    for (const perm of PERMISSION_CATALOG) {
      expect(perm.key).toMatch(/^[a-z_]+\.[a-z_]+$/);
    }
  });

  it('templates only use permissions from the catalog', () => {
    const known = new Set(ALL_PERMISSION_KEYS);
    for (const template of ROLE_TEMPLATES) {
      for (const key of template.permissions) {
        expect(known.has(key)).toBe(true);
      }
    }
  });

  it('keeps the cashier close blind and without cancel or return', () => {
    const cashier = ROLE_TEMPLATES.find((t) => t.key === 'cashier')!;
    expect(cashier.permissions).not.toContain('cash.view_expected');
    expect(cashier.permissions).not.toContain('sale.cancel');
    expect(cashier.permissions).not.toContain('sale.return');
    expect(cashier.permissions).not.toContain('product.view_cost');
  });

  it('gives only the administrator the business-level management permissions', () => {
    for (const key of [
      'role.manage',
      'branch.manage',
      'business.update',
      'audit.view',
    ]) {
      const holders = ROLE_TEMPLATES.filter((t) => t.permissions.includes(key));
      expect(holders.map((t) => t.key)).toEqual(['admin']);
    }
  });
});
