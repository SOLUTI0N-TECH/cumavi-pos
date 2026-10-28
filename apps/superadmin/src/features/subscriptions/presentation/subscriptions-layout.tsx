'use client';

import { PageHeader, Skeleton, StatCard } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import type { PlatformPermission } from '@/features/session/domain/admin-session';
import { useCanAdmin } from '@/shared/require-permission';
import { SectionTabs } from '@/shared/section-tabs';
import { useSubscriptionSummary } from './use-subscriptions';

const TABS: { key: 'subscriptions' | 'invoices' | 'plans'; href: string; anyOf: PlatformPermission[] }[] = [
  { key: 'subscriptions', href: '/suscripciones', anyOf: ['platform.subscriptions.view'] },
  { key: 'invoices', href: '/suscripciones/cobros', anyOf: ['platform.subscriptions.view'] },
  { key: 'plans', href: '/suscripciones/planes', anyOf: ['platform.subscriptions.view', 'platform.plans.manage'] },
];

/** Header and tabs of /suscripciones, /suscripciones/cobros and /suscripciones/planes (A4). */
export function SubscriptionsLayout({ children }: { children: ReactNode }) {
  const t = useTranslations('subscriptions');
  const can = useCanAdmin();

  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      {can('platform.subscriptions.view') && <SubscriptionSummaryCards />}
      <SectionTabs
        label={t('tabsLabel')}
        tabs={TABS.filter((tab) => tab.anyOf.some(can)).map((tab) => ({ key: tab.key, href: tab.href, label: t(`tabs.${tab.key}`) }))}
      />
      {children}
    </>
  );
}

/** MRR, trials, overdue charges, collected this month and reports to review; each opens its filter. */
export function SubscriptionSummaryCards() {
  const t = useTranslations('subscriptions.summary');
  const summary = useSubscriptionSummary();

  if (summary.isPending || summary.isError) {
    return (
      <div className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5" aria-busy={summary.isPending}>
        {Array.from({ length: 5 }, (_, index) => (
          <Skeleton key={index} className="h-[106px] rounded-2xl" />
        ))}
      </div>
    );
  }
  const data = summary.data;
  const cards = [
    {
      key: 'mrr',
      href: '/suscripciones?estado=active',
      value: formatMoney(data.mrr),
      detail: t('mrrHint', { count: data.byStatus.active + data.byStatus.past_due }),
    },
    {
      key: 'trialing',
      href: data.trialsEnding > 0 ? '/suscripciones?prueba=por-terminar' : '/suscripciones?estado=trialing',
      value: String(data.byStatus.trialing),
      detail: t('trialingHint', { count: data.trialsEnding }),
    },
    {
      key: 'overdue',
      href: '/suscripciones/cobros?estado=overdue',
      value: String(data.overdue.count),
      detail: t('overdueHint', { amount: formatMoney(data.overdue.amount) }),
    },
    {
      key: 'collected',
      href: '/suscripciones/cobros?estado=paid',
      value: formatMoney(data.collectedThisMonth.amount),
      detail: t('collectedHint', { count: data.collectedThisMonth.count }),
    },
    {
      key: 'reports',
      href: '/suscripciones?informado=1',
      value: String(data.pendingReports),
      detail: t('reportsHint'),
    },
  ] as const;

  return (
    <section aria-label={t('label')} className="mb-6 grid grid-cols-2 gap-4 lg:grid-cols-5">
      {cards.map((card) => (
        <Link key={card.key} href={card.href} className="rounded-2xl transition hover:-translate-y-0.5 hover:shadow-sm last:col-span-2 lg:last:col-span-1">
          <StatCard
            className="h-full"
            label={t(card.key)}
            value={<span className={card.value.length > 6 ? 'text-xl whitespace-nowrap' : undefined}>{card.value}</span>}
            detail={card.detail}
          />
        </Link>
      ))}
    </section>
  );
}
