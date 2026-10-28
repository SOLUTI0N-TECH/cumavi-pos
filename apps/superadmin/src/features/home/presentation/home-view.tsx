'use client';

import { BUSINESS_STATUSES } from '@cumavi-pos/api-client';
import { Card, CardHeader, PageHeader, Skeleton, StatCard } from '@cumavi-pos/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useBusinessTotals } from '@/features/businesses/presentation/use-businesses';
import { MetricsBlocks } from '@/features/metrics/presentation/metrics-blocks';
import { useSignedInSession } from '@/features/session/presentation/session-provider';
import { SubscriptionSummaryCards } from '@/features/subscriptions/presentation/subscriptions-layout';
import { useCanAdmin } from '@/shared/require-permission';
import { sectionsFor } from '@/shared/shell/navigation';

/** Inicio: businesses per status (A1), subscriptions (A4) and the platform metrics (A2, BP3). */
export function HomeView() {
  const t = useTranslations('home');
  const nav = useTranslations('nav.items');
  const { user, admin } = useSignedInSession();
  const can = useCanAdmin();
  const planned = sectionsFor(admin, { includePlanned: true }).filter((section) => !section.ready);
  const firstName = user.displayName.split(' ')[0] ?? user.displayName;

  return (
    <>
      <PageHeader title={t('greeting', { name: firstName })} description={t('subtitle', { role: admin.role.name })} />
      {can('platform.businesses.view') && <BusinessTotals />}
      {can('platform.subscriptions.view') && (
        <section className="mb-2" aria-label={t('subscriptionsTitle')}>
          <CardHeader title={t('subscriptionsTitle')} className="mb-3" />
          <SubscriptionSummaryCards />
        </section>
      )}
      {can('platform.metrics.view') && <MetricsBlocks />}
      <div className="grid gap-4 md:grid-cols-3">
        <Card>
          <CardHeader title={t('accessTitle')} />
          <p className="text-[15px]">{t('accessCount', { count: admin.permissions.length })}</p>
        </Card>
        {planned.length > 0 && (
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
        )}
      </div>
    </>
  );
}

/** One card per status; each opens the business list with that filter. */
function BusinessTotals() {
  const t = useTranslations('home');
  const totals = useBusinessTotals();
  const keys = ['all', ...BUSINESS_STATUSES] as const;

  return (
    <section aria-label={t('totalsTitle')} className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-4">
      {keys.map((key) =>
        totals.isPending ? (
          <Skeleton key={key} className="h-[106px] rounded-2xl" />
        ) : (
          <Link
            key={key}
            href={key === 'all' ? '/negocios' : `/negocios?estado=${key}`}
            className="rounded-2xl transition hover:-translate-y-0.5 hover:shadow-sm"
          >
            <StatCard label={t(`totals.${key}`)} value={totals.data?.[key] ?? '—'} className="h-full" />
          </Link>
        ),
      )}
    </section>
  );
}
