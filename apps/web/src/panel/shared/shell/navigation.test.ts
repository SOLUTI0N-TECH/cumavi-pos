import { describe, expect, it } from 'vitest';

import { DEMO_ACCOUNTS } from '@/panel/features/session/data/demo-accounts';
import { NAV_SECTIONS, sectionHref, sectionsFor } from './navigation';

function membershipOf(phone: string) {
  return DEMO_ACCOUNTS.find((account) => account.phone === phone)!.memberships[0]!;
}

const keys = (sections: { key: string }[]) => sections.map((section) => section.key);

describe('sectionsFor', () => {
  it('shows every section to the owner', () => {
    expect(sectionsFor(membershipOf('76543210'), 'branch-c1', { includePlanned: true })).toHaveLength(
      NAV_SECTIONS.length,
    );
  });

  it('follows the role permissions (docs/modulos/roles.md templates)', () => {
    const cashier = sectionsFor(membershipOf('76543212'), 'branch-c2', { includePlanned: true });
    expect(keys(cashier)).toEqual(['home', 'orders', 'sales', 'products', 'customers']);

    const stock = sectionsFor(membershipOf('76543213'), 'branch-c1', { includePlanned: true });
    expect(keys(stock)).toEqual(['home', 'products', 'inventory', 'purchases']);
  });

  it('hides branch sections in a branch the member may not use', () => {
    const cashierElsewhere = sectionsFor(membershipOf('76543212'), 'branch-c1', { includePlanned: true });
    expect(keys(cashierElsewhere)).not.toContain('orders');
    expect(keys(cashierElsewhere)).toContain('customers');
  });

  it('keeps planned sections out of the menu', () => {
    const managerMenu = ['home', 'orders', 'sales', 'cash', 'products', 'inventory', 'purchases', 'customers', 'reports', 'settings'];
    // The owner also manages the online store.
    expect(keys(sectionsFor(membershipOf('76543210'), 'branch-c1'))).toEqual([...managerMenu.slice(0, -1), 'onlineStore', 'settings']);
    expect(keys(sectionsFor(membershipOf('76543211'), 'branch-c1'))).toEqual(managerMenu);
    expect(keys(sectionsFor(membershipOf('76543212'), 'branch-c2'))).toEqual(['home', 'orders', 'sales', 'products', 'customers']);
  });
});

describe('sectionHref', () => {
  it('builds trailing-slash panel paths', () => {
    expect(sectionHref('illimani-store', { path: '' })).toBe('/panel/illimani-store/');
    expect(sectionHref('illimani-store', { path: 'ventas' })).toBe('/panel/illimani-store/ventas/');
  });
});
