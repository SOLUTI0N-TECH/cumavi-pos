'use client';

import { Card, CardHeader, PageHeader } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';

import { useSignedInSession } from '@/features/session/presentation/session-provider';
import { sectionsFor } from '@/shared/shell/navigation';

/**
 * Inicio. Platform metrics arrive with A1/A2 (backend requests BP2, BP3);
 * meanwhile it shows the role and the sections this role will reach.
 */
export function HomeView() {
  const t = useTranslations('home');
  const nav = useTranslations('nav.items');
  const { user, admin } = useSignedInSession();
  const planned = sectionsFor(admin, { includePlanned: true }).filter((section) => !section.ready);
  const firstName = user.displayName.split(' ')[0] ?? user.displayName;

  return (
    <>
      <PageHeader title={t('greeting', { name: firstName })} description={t('subtitle', { role: admin.role.name })} />
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader title={t('accessTitle')} />
          <p className="text-[15px]">{t('accessCount', { count: admin.permissions.length })}</p>
        </Card>
        <Card className="md:col-span-2">
          <CardHeader title={t('comingTitle')} description={t('comingMessage')} />
          <p className="mb-3 text-sm font-semibold text-secondary">{t('sectionsTitle')}</p>
          <ul className="flex flex-wrap gap-2">
            {planned.map((section) => {
              const Icon = section.icon;
              return (
                <li
                  key={section.key}
                  className="flex items-center gap-2 rounded-full border border-divider px-3.5 py-1.5 text-sm font-semibold text-ink-soft"
                >
                  <Icon className="size-4" />
                  {nav(section.key)}
                  <span className="text-xs text-placeholder">{section.phase}</span>
                </li>
              );
            })}
          </ul>
        </Card>
      </div>
    </>
  );
}
