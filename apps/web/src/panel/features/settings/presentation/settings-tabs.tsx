'use client';

import { cn, PageHeader } from '@cumavi-pos/ui';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { isBranchScoped, type Permission } from '@/panel/features/session/domain/permission-catalog';

export type SettingsTabKey = 'business' | 'preferences' | 'branches' | 'roles';

interface SettingsTab {
  key: SettingsTabKey;
  path: string;
  anyOf: readonly Permission[];
}

/** Sub-sections of Configuración built in N1; payment methods (N4), team (N8) and plan (N11) join later. */
export const SETTINGS_TABS: readonly SettingsTab[] = [
  { key: 'business', path: 'negocio', anyOf: ['business.update'] },
  { key: 'preferences', path: 'ajustes', anyOf: ['business.settings'] },
  { key: 'branches', path: 'sucursales', anyOf: ['branch.manage', 'cash_register.manage'] },
  { key: 'roles', path: 'roles', anyOf: ['member.view', 'role.manage'] },
];

export function useSettingsTabs(): SettingsTab[] {
  const { branches, canIn } = useActiveBusiness();
  // A branch permission counts if the member has it in any of their branches.
  const allowed = (permission: Permission) =>
    isBranchScoped(permission)
      ? branches.some((branch) => canIn(permission, branch.id))
      : canIn(permission, null);
  return SETTINGS_TABS.filter((tab) => tab.anyOf.some(allowed));
}

/** Header and section links shared by every Configuración page. */
export function SettingsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('panel.settings');
  const { business } = useActiveBusiness();
  const pathname = usePathname();
  const tabs = useSettingsTabs();

  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <nav aria-label={t('tabsLabel')} className="scroll-row -mx-1 mb-6 flex gap-2 overflow-x-auto px-1 pb-1">
        {tabs.map((tab) => {
          const href = `/panel/${business.slug}/configuracion/${tab.path}/`;
          const active = pathname.startsWith(href.replace(/\/$/, ''));
          return (
            <Link
              key={tab.key}
              href={href}
              aria-current={active ? 'page' : undefined}
              className={cn(
                'inline-flex h-10 shrink-0 items-center rounded-full border px-4 text-[15px] font-semibold whitespace-nowrap transition-colors',
                active
                  ? 'border-ink bg-ink text-white'
                  : 'border-border-soft bg-surface text-ink-soft hover:border-ink hover:text-primary',
              )}
            >
              {t(`tabs.${tab.key}`)}
            </Link>
          );
        })}
      </nav>
      {children}
    </>
  );
}
