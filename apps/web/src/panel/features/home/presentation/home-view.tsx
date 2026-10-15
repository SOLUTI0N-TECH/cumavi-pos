'use client';

import { Card, CardHeader, PageHeader, StatusPill } from '@cumavi-pos/ui';
import { MapPin } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { sectionsFor } from '@/panel/shared/shell/navigation';

/**
 * Inicio. Until the sales phase (N5) brings the dashboard, it shows the
 * business, the active branch and what this role can reach.
 */
export function HomeView() {
  const t = useTranslations('panel.home');
  const nav = useTranslations('panel.nav.items');
  const { user } = useSignedInSession();
  const { membership, business, branch } = useActiveBusiness();
  const firstName = user.displayName.split(' ')[0] ?? user.displayName;
  const planned = sectionsFor(membership, branch?.id, { includePlanned: true }).filter(
    (section) => !section.ready,
  );

  return (
    <>
      <PageHeader
        title={t('greeting', { name: firstName })}
        description={t('subtitle', { business: business.name, role: membership.role.name })}
      />
      <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
        <Card>
          <CardHeader
            title={t('businessTitle')}
            action={
              <StatusPill tone={business.status === 'active' ? 'success' : 'error'} dot>
                {t(`status.${business.status}`)}
              </StatusPill>
            }
          />
          <p className="text-lg font-bold">{business.name}</p>
          <p className="mt-3 text-sm font-semibold text-secondary">{t('storeLink')}</p>
          <a
            href={`/${business.slug}/`}
            target="_blank"
            rel="noopener"
            className="text-[15px] font-semibold text-info-text underline-offset-4 hover:underline"
          >
            /{business.slug}
          </a>
        </Card>

        <Card>
          <CardHeader title={t('branchTitle')} />
          <p className="flex items-center gap-2 text-lg font-bold">
            <MapPin className="size-5 text-secondary" />
            {branch ? `${branch.code} · ${branch.name}` : '—'}
          </p>
          <p className="mt-3 text-[15px] text-secondary">
            {membership.isOwner || membership.allBranches
              ? t('allBranches')
              : t('someBranches', { count: membership.branches.length })}
          </p>
        </Card>

        <Card>
          <CardHeader title={t('accessTitle')} />
          <p className="text-[15px]">
            {membership.isOwner
              ? t('accessOwner')
              : t('accessRole', { count: membership.permissions.length, role: membership.role.name })}
          </p>
        </Card>

        <Card className="md:col-span-2 xl:col-span-3">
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
