'use client';

import { PageHeader } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { isBranchScoped, type Permission } from '@/panel/features/session/domain/permission-catalog';
import { SectionTabs } from '@/panel/shared/section-tabs';

export type SettingsTabKey = 'business' | 'preferences' | 'branches' | 'paymentMethods' | 'team' | 'roles' | 'audit';

interface SettingsTab {
  key: SettingsTabKey;
  path: string;
  anyOf: readonly Permission[];
}

/** Sub-sections of Configuración (N1; payment methods N4; team, roles editing and audit N8); plan (N11) joins later. */
export const SETTINGS_TABS: readonly SettingsTab[] = [
  { key: 'business', path: 'negocio', anyOf: ['business.update'] },
  { key: 'preferences', path: 'ajustes', anyOf: ['business.settings'] },
  { key: 'branches', path: 'sucursales', anyOf: ['branch.manage', 'cash_register.manage'] },
  { key: 'paymentMethods', path: 'metodos-de-pago', anyOf: ['payment_method.manage'] },
  { key: 'team', path: 'equipo', anyOf: ['member.view'] },
  { key: 'roles', path: 'roles', anyOf: ['member.view', 'role.manage'] },
  { key: 'audit', path: 'auditoria', anyOf: ['audit.view'] },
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
  const tabs = useSettingsTabs();

  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <SectionTabs
        label={t('tabsLabel')}
        tabs={tabs.map((tab) => ({
          key: tab.key,
          href: `/panel/${business.slug}/configuracion/${tab.path}/`,
          label: t(`tabs.${tab.key}`),
        }))}
      />
      {children}
    </>
  );
}
