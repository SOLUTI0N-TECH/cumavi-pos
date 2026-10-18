import { describe, expect, it } from 'vitest';

import { DEMO_ADMINS } from '@/features/session/data/mock-auth-repository';
import { buildCsp } from '../security';
import { safeNextPath } from '../session-routes';
import { NAV_SECTIONS, sectionsFor } from './navigation';

const [platformAdmin, support] = DEMO_ADMINS.map((demo) => demo.admin) as [
  (typeof DEMO_ADMINS)[number]['admin'],
  (typeof DEMO_ADMINS)[number]['admin'],
];

describe('sectionsFor', () => {
  it('shows every section to the platform administrator', () => {
    expect(sectionsFor(platformAdmin, { includePlanned: true })).toHaveLength(NAV_SECTIONS.length);
  });

  it('follows the platform permissions of the role', () => {
    expect(sectionsFor(support, { includePlanned: true }).map((section) => section.key)).toEqual([
      'home',
      'businesses',
      'users',
      'audit',
    ]);
  });

  it('keeps planned sections out of the menu', () => {
    expect(sectionsFor(platformAdmin).map((section) => section.key)).toEqual(['home', 'businesses', 'users', 'team', 'audit']);
    expect(sectionsFor(support).map((section) => section.key)).toEqual(['home', 'businesses', 'users', 'audit']);
  });
});

describe('security', () => {
  it('only runs nonce scripts and blocks framing', () => {
    const csp = buildCsp({ nonce: 'n1', isDev: false, apiOrigin: 'https://api.cumavi.shop' });
    expect(csp).toContain("'nonce-n1' 'strict-dynamic'");
    expect(csp).toContain("frame-ancestors 'none'");
    expect(csp).toContain('https://api.cumavi.shop');
  });

  it('only returns to pages of this app after signing in', () => {
    expect(safeNextPath('/negocios')).toBe('/negocios');
    expect(safeNextPath('//evil.test')).toBe('/');
    expect(safeNextPath('/ingresar')).toBe('/');
  });
});
