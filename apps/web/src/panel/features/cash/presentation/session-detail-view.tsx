'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { buttonClasses, Card, CardHeader, EmptyState, formatMoney, StatusPill } from '@cumavi-pos/ui';
import { ArrowDownLeft, ArrowLeft, ArrowUpRight, Image as ImageIcon, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { MethodBadge } from '@/panel/features/payment-methods/presentation/payment-methods-view';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import type { CashMovement, CashSession, MethodTotal } from '../domain/cash';
import { Figure } from './open-sessions-view';
import { DifferencePill } from './sessions-history-view';
import { useCashSession } from './use-cash';

/** Detail of a cash session: live while open, its frozen snapshot once closed (CAJ-R6). */
export function SessionDetailView({ sessionId }: { sessionId: string }) {
  const t = useTranslations('panel.cash.detail');
  const { business, branches } = useActiveBusiness();
  const params = useSearchParams();
  // Opened from another branch's card: read it with that branch.
  const requested = params.get('sucursal');
  const branchId = branches.some((branch) => branch.id === requested) ? requested : null;
  const { session, movements } = useCashSession(sessionId, branchId);

  return (
    <RequirePermission anyOf={['cash.view_all_sessions']}>
      {session.isPending ? (
        <PageSkeleton />
      ) : session.isError && isApiError(session.error) && session.error.code === 'cashSessionNotFound' ? (
        <EmptyState
          icon={<Wallet className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/caja/historial/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : session.isError ? (
        <LoadError error={session.error} onRetry={() => session.refetch()} />
      ) : (
        <SessionDetail
          session={session.data}
          movements={movements.data ?? []}
          movementsLoading={movements.isPending}
        />
      )}
    </RequirePermission>
  );
}

function SessionDetail({
  session,
  movements,
  movementsLoading,
}: {
  session: CashSession;
  movements: CashMovement[];
  movementsLoading: boolean;
}) {
  const t = useTranslations('panel.cash.detail');
  const cash = useTranslations('panel.cash');
  const { business, branches, canIn } = useActiveBusiness();
  const dateTime = useDateTime();
  const open = session.status === 'open';
  const showExpected = !open || canIn('cash.view_expected', session.branchId);
  const expected = session.expectedAmount ?? session.summary.expectedAmount ?? null;
  const branchName = branches.find((branch) => branch.id === session.branchId)?.name ?? '';
  const { summary } = session;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-col gap-1">
        <Link
          href={`/panel/${business.slug}/caja/${open ? '' : 'historial/'}`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {t('back')}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
            {session.cashRegisterName} · {branchName}
          </h1>
          <StatusPill tone={open ? 'success' : 'neutral'} dot>
            {open ? cash('open.openPill') : t('closedPill')}
          </StatusPill>
        </div>
        <p className="text-[15px] text-secondary">
          {t('opened', { name: session.openedBy, date: dateTime(session.openedAt) })}
          {session.closedAt && session.closedBy && <> · {t('closed', { name: session.closedBy, date: dateTime(session.closedAt) })}</>}
        </p>
      </div>

      <Card>
        <CardHeader title={t('cashTitle')} description={open ? t('liveHint') : t('snapshotHint')} />
        <dl className="grid grid-cols-2 gap-4 sm:grid-cols-4">
          <Figure label={t('opening')} value={formatMoney(session.openingAmount)} />
          {showExpected && expected !== null && <Figure label={t('expected')} value={formatMoney(expected)} strong />}
          {!open && session.countedAmount !== null && <Figure label={t('counted')} value={formatMoney(session.countedAmount)} strong />}
          {!open && session.difference !== null && (
            <div className="flex flex-col gap-1">
              <dt className="text-[13px] text-secondary">{t('difference')}</dt>
              <dd>
                <DifferencePill difference={session.difference} className="text-[15px]" />
              </dd>
            </div>
          )}
        </dl>
        {showExpected && (
          <p className="mt-4 text-[13px] text-secondary">
            {t('formula', {
              opening: formatMoney(session.openingAmount),
              sales: formatMoney(cashOf(summary.sales.byMethod)),
              refunds: formatMoney(cashOf(summary.refunds.byMethod)),
              cashIn: formatMoney(summary.cashIn),
              cashOut: formatMoney(summary.cashOut),
            })}
          </p>
        )}
        {session.note && <p className="mt-3 rounded-xl bg-surface-muted px-4 py-3 text-[15px]">{session.note}</p>}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('salesTitle', { count: summary.sales.count })} description={formatMoney(summary.sales.total)} />
          <MethodTotals totals={summary.sales.byMethod} empty={t('noSales')} />
          {summary.refunds.count > 0 && (
            <>
              <h3 className="mt-5 mb-2 font-bold">{t('refundsTitle', { count: summary.refunds.count })}</h3>
              <MethodTotals totals={summary.refunds.byMethod} empty="" />
            </>
          )}
        </Card>

        <Card>
          <CardHeader title={t('movementsTitle')} description={t('movementsHint')} />
          {movementsLoading ? (
            <PageSkeleton blocks={1} />
          ) : movements.length === 0 ? (
            <p className="text-sm text-secondary">{t('noMovements')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-divider-soft">
              {movements.map((movement) => (
                <li key={movement.id} className="flex items-start gap-3 py-3">
                  <span
                    className={
                      movement.type === 'in'
                        ? 'flex size-9 shrink-0 items-center justify-center rounded-full bg-success-surface text-success-text'
                        : 'flex size-9 shrink-0 items-center justify-center rounded-full bg-error-surface text-error-text'
                    }
                  >
                    {movement.type === 'in' ? <ArrowDownLeft className="size-4" /> : <ArrowUpRight className="size-4" />}
                  </span>
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="font-semibold">{t(`reasons.${movement.reason}`)}</span>
                    <span className="text-[13px] text-secondary">
                      {[movement.description, movement.userName, dateTime(movement.createdAt)].filter(Boolean).join(' · ')}
                    </span>
                    {movement.photoUrl && (
                      <a
                        href={movement.photoUrl}
                        target="_blank"
                        rel="noopener"
                        className="mt-1 inline-flex items-center gap-1 text-[13px] font-semibold text-primary hover:underline"
                      >
                        <ImageIcon className="size-3.5" />
                        {t('receipt')}
                      </a>
                    )}
                  </span>
                  <span
                    className={
                      movement.type === 'in'
                        ? 'font-bold whitespace-nowrap text-success-text tabular-nums'
                        : 'font-bold whitespace-nowrap text-error-text tabular-nums'
                    }
                  >
                    {movement.type === 'in' ? '+' : '−'}
                    {formatMoney(movement.amount)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
    </div>
  );
}

function MethodTotals({ totals, empty }: { totals: MethodTotal[]; empty: string }) {
  const t = useTranslations('panel.cash.detail');
  if (totals.length === 0) return <p className="text-sm text-secondary">{empty}</p>;
  return (
    <ul className="flex flex-col divide-y divide-divider-soft rounded-xl border border-divider text-sm">
      {totals.map((total) => (
        <li key={total.methodId} className="flex items-center justify-between gap-3 px-3 py-2.5">
          <span className="flex flex-col">
            <MethodBadge name={total.name} type={total.type} />
            <span className="pl-6 text-[12px] text-secondary">
              {[total.count === undefined ? null : t('operations', { count: total.count }), total.isCash ? t('countsInCash') : null]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
          <span className="font-semibold tabular-nums">{formatMoney(total.amount)}</span>
        </li>
      ))}
    </ul>
  );
}

function cashOf(totals: MethodTotal[]): number {
  return totals.filter((total) => total.isCash).reduce((sum, total) => sum + total.amount, 0);
}
