import { Building2, CreditCard, House, type LucideIcon, ScrollText, ShieldCheck, UserRound } from 'lucide-react';

import { canAnyAdmin, type PlatformPermission, type SuperAdmin } from '@/features/session/domain/admin-session';

export type NavGroup = 'platform' | 'team';
export type NavKey = 'home' | 'businesses' | 'subscriptions' | 'users' | 'team' | 'audit';

export interface NavSection {
  key: NavKey;
  group: NavGroup;
  /** Path of the section; `/` for Inicio. */
  href: string;
  icon: LucideIcon;
  /** Shown with any of these permissions; empty means every superadmin. */
  anyOf: readonly PlatformPermission[];
  /** Phase that builds it (docs/paneles/panel-plataforma.md §6). */
  phase: string;
  /** Built and reachable. Planned sections stay out of the menu. */
  ready: boolean;
}

export const NAV_GROUPS: readonly NavGroup[] = ['platform', 'team'];

/** Menu of the superadmin, as mapped in docs/paneles/panel-plataforma.md §3. */
export const NAV_SECTIONS: readonly NavSection[] = [
  { key: 'home', group: 'platform', href: '/', icon: House, anyOf: [], phase: 'P0', ready: true },
  { key: 'businesses', group: 'platform', href: '/negocios', icon: Building2, anyOf: ['platform.businesses.view'], phase: 'A1', ready: false },
  {
    key: 'subscriptions',
    group: 'platform',
    href: '/suscripciones',
    icon: CreditCard,
    anyOf: ['platform.subscriptions.view', 'platform.plans.manage'],
    phase: 'A4',
    ready: false,
  },
  { key: 'users', group: 'platform', href: '/usuarios', icon: UserRound, anyOf: ['platform.users.view'], phase: 'A1', ready: false },
  { key: 'team', group: 'team', href: '/equipo', icon: ShieldCheck, anyOf: ['platform.superadmins.manage'], phase: 'A2', ready: false },
  { key: 'audit', group: 'team', href: '/auditoria', icon: ScrollText, anyOf: ['platform.audit.view'], phase: 'A2', ready: false },
];

export function sectionsFor(
  admin: SuperAdmin,
  { includePlanned = false }: { includePlanned?: boolean } = {},
): NavSection[] {
  return NAV_SECTIONS.filter((section) => (includePlanned || section.ready) && canAnyAdmin(admin, section.anyOf));
}
