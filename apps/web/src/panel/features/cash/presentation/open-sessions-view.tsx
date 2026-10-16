'use client';

import { Card, cn, EmptyState, formatMoney, PageHeader, StatusPill } from '@cumavi-pos/ui';
import { ChevronRight, Lock, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { MethodBadge } from '@/panel/features/payment-methods/presentation/payment-methods-view';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { SectionTabs } from '@/panel/shared/section-tabs';
import { useRelativeTime } from '@/panel/shared/use-relative-time';
import type { CashSession } from '../domain/cash';
import { useCashBranches, useOpenSessions } from './use-cash';

/** Header of the Caja pages: Abiertas | Historial. */
export function CashLayout({ description, children }: { description?: string; children: ReactNode }) {
  const t = useTranslations('panel.cash');
  const { business } = useActiveBusiness();
  const base = `/panel/${business.slug}/caja/`;
  return (
    <>
      <PageHeader title={t('title')} description={description} />
      <SectionTabs
        label={t('tabsLabel')}
        tabs={[
          { key: 'open', href: base, label: t('tabs.open') },
          { key: 'history', href: `${base}historial/`, label: t('tabs.history') },
        ]}
      />
      {children}
    </>
  );
}

/** Caja → Abiertas (N4): every open register of the branches the member watches, refreshed live. */
export function OpenSessionsView() {
  const t = useTranslations('panel.cash.open');
  const branches = useCashBranches();
  const queries = useOpenSessions();
  const failed = queries.find((query) => query.isError);

  return (
    <RequirePermission anyOf={['cash.view_all_sessions']}>
      <CashLayout description={t('description')}>
        {queries.some((query) => query.isPending) ? (
          <PageSkeleton blocks={2} />
        ) : failed ? (
          <LoadError error={failed.error} onRetry={() => failed.refetch()} />
        ) : (
          <div className="flex flex-col gap-8">
            {branches.map((branch, index) => {
              const sessions = queries[index]?.data ?? [];
              return (
                <section key={branch.id} aria-labelledby={`branch-${branch.id}`}>
                  <h2 id={`branch-${branch.id}`} className="mb-3 text-lg font-bold tracking-tight">
                    {branch.name}
                  </h2>
                  {sessions.length === 0 ? (
                    <EmptyState dashed icon={<Lock className="size-7" />} title={t('noneTitle')} message={t('noneMessage')} />
                  ) : (
                    <ul className="grid gap-4 lg:grid-cols-2">
                      {sessions.map((session) => (
                        <li key={session.id}>
                          <OpenSessionCard session={session} />
                        </li>
                      ))}
                    </ul>
                  )}
                </section>
              );
            })}
            {branches.length === 0 && (
              <EmptyState icon={<Wallet className="size-7" />} title={t('noneTitle')} message={t('noneMessage')} />
            )}
          </div>
        )}
      </CashLayout>
    </RequirePermission>
  );
}

function OpenSessionCard({ session }: { session: CashSession }) {
  const t = useTranslations('panel.cash.open');
  const { business, canIn } = useActiveBusiness();
  const relative = useRelativeTime();
  const showExpected = canIn('cash.view_expected', session.branchId);
  const { summary } = session;

  return (
    <Card className="flex flex-col gap-4">
      <div className="flex items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <span className="flex items-center gap-2 text-lg font-bold">
            {session.cashRegisterName}
            <StatusPill tone="success" dot>
              {t('openPill')}
            </StatusPill>
          </span>
          <span className="text-[13px] text-secondary">
            {t('openedBy', { name: session.openedBy, time: relative(session.openedAt) })}
          </span>
        </div>
        <Link
          href={`/panel/${business.slug}/caja/sesiones/${session.id}/?sucursal=${session.branchId}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline"
        >
          {t('detail')}
          <ChevronRight className="size-4" />
        </Link>
      </div>

      <dl className="grid grid-cols-2 gap-3 sm:grid-cols-3">
        <Figure label={t('opening')} value={formatMoney(session.openingAmount)} />
        <Figure label={t('sales', { count: summary.sales.count })} value={formatMoney(summary.sales.total)} strong />
        {showExpected && (
          <Figure label={t('expected')} value={formatMoney(session.expectedAmount ?? summary.expectedAmount ?? 0)} strong />
        )}
      </dl>

      {summary.sales.byMethod.length > 0 && (
        <ul className="flex flex-col divide-y divide-divider-soft rounded-xl border border-divider text-sm">
          {summary.sales.byMethod.map((total) => (
            <li key={total.methodId} className="flex items-center justify-between gap-3 px-3 py-2">
              <MethodBadge name={total.name} type={total.type} />
              <span className="tabular-nums">{formatMoney(total.amount)}</span>
            </li>
          ))}
        </ul>
      )}

      <div className="flex flex-wrap gap-x-5 gap-y-1 text-[13px] text-secondary">
        <span>{t('cashIn', { amount: formatMoney(summary.cashIn) })}</span>
        <span>{t('cashOut', { amount: formatMoney(summary.cashOut) })}</span>
        {summary.refunds.count > 0 && <span>{t('refunds', { amount: formatMoney(summary.refunds.total) })}</span>}
      </div>
    </Card>
  );
}

export function Figure({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'success' | 'error' | 'warning' }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] text-secondary">{label}</dt>
      <dd
        className={cn(
          'tabular-nums',
          strong ? 'text-lg font-bold' : 'font-semibold',
          tone === 'success' && 'text-success-text',
          tone === 'error' && 'text-error-text',
          tone === 'warning' && 'text-warning-text',
        )}
      >
        {value}
      </dd>
    </div>
  );
}
