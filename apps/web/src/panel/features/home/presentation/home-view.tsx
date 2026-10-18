'use client';

import { Card, CardHeader, Chip, cn, formatMoney, PageHeader, StatusPill } from '@cumavi-pos/ui';
import { ArrowDownRight, ArrowUpRight, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useOpenSessions, useCashBranches } from '@/panel/features/cash/presentation/use-cash';
import { StockPill } from '@/panel/features/catalog/presentation/stock-pill';
import { useStock } from '@/panel/features/inventory/presentation/use-inventory';
import { daysUntil } from '@/panel/features/purchases/domain/purchase';
import { usePayables } from '@/panel/features/purchases/presentation/use-purchases';
import { rangeOf } from '@/panel/features/reports/domain/report';
import { useMarginReport, useSalesReport } from '@/panel/features/reports/presentation/use-reports';
import { BarList } from '@/panel/shared/charts';
import { growth } from '@/panel/features/sales/domain/sale';
import { type Period, PERIODS, periodRange } from '@/panel/features/sales/domain/periods';
import { saleTones } from '@/panel/features/sales/presentation/sales-view';
import { useSales, useSalesSummary } from '@/panel/features/sales/presentation/use-sales';
import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { boliviaToday } from '@/panel/shared/dates';
import { sectionsFor } from '@/panel/shared/shell/navigation';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useRelativeTime } from '@/panel/shared/use-relative-time';

/** Inicio (N5): sales of the period, open registers, low stock and the latest sales of the active branch. */
export function HomeView() {
  const t = useTranslations('panel.home');
  const { user } = useSignedInSession();
  const { membership, business, branch, can } = useActiveBusiness();
  const firstName = user.displayName.split(' ')[0] ?? user.displayName;
  const seesSales = can('sale.view_all') || can('sale.view_own');
  const watchesCash = useCashBranches().length > 0;

  return (
    <>
      <PageHeader
        title={t('greeting', { name: firstName })}
        description={t('subtitle', { business: business.name, role: membership.role.name, branch: branch?.name ?? '—' })}
      />
      <div className="grid gap-5 xl:grid-cols-3">
        {seesSales && <SalesBlock className="xl:col-span-3" />}
        {can('report.sales') && <MonthMixCard />}
        {watchesCash && <OpenRegistersCard />}
        {can('product.view') && <LowStockCard />}
        {can('purchase.view') && <PayablesCard />}
        {seesSales && <RecentSalesCard />}
        <ComingCard className={cn(!seesSales && !watchesCash && 'xl:col-span-3')} />
      </div>
    </>
  );
}

function SalesBlock({ className }: { className?: string }) {
  const t = useTranslations('panel.home.sales');
  const { business, can } = useActiveBusiness();
  const [period, setPeriod] = useState<Period>('today');
  const range = periodRange(period, boliviaToday());
  const summary = useSalesSummary(range, true);
  const current = summary.data?.current;
  const previous = summary.data?.previous;

  return (
    <section className={cn('flex flex-col gap-3', className)} aria-labelledby="home-sales">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <h2 id="home-sales" className="text-lg font-bold tracking-tight">
          {can('sale.view_all') ? t('title') : t('titleOwn')}
        </h2>
        <div className="flex gap-2" role="group" aria-label={t('period')}>
          {PERIODS.map((value) => (
            <Chip key={value} className="h-9 text-sm" selected={period === value} onClick={() => setPeriod(value)}>
              {t(`periods.${value}`)}
            </Chip>
          ))}
        </div>
      </div>
      <div className="grid gap-4 sm:grid-cols-3" aria-busy={summary.isFetching}>
        <Metric
          label={t('net')}
          value={current ? formatMoney(current.net) : '—'}
          change={current && previous ? growth(current.net, previous.net) : null}
          compare={t(`compare.${period}`)}
          strong
        />
        <Metric
          label={t('count')}
          value={current ? String(current.count) : '—'}
          change={current && previous ? growth(current.count, previous.count) : null}
          compare={t(`compare.${period}`)}
        />
        <Metric
          label={t('average')}
          value={current ? formatMoney(current.average) : '—'}
          change={current && previous ? growth(current.average, previous.average) : null}
          compare={t(`compare.${period}`)}
        />
      </div>
      <Link
        href={`/panel/${business.slug}/ventas/?rango=${period === 'today' ? 'hoy' : period === 'week' ? '7d' : '30d'}`}
        className="inline-flex items-center gap-1 self-start text-sm font-semibold text-primary hover:underline"
      >
        {t('seeSales')}
        <ChevronRight className="size-4" />
      </Link>
    </section>
  );
}

function Metric({
  label,
  value,
  change,
  compare,
  strong,
}: {
  label: string;
  value: string;
  change: number | null;
  compare: string;
  strong?: boolean;
}) {
  const t = useTranslations('panel.home.sales');
  const up = change !== null && change >= 0;
  return (
    <Card className="flex flex-col gap-1">
      <span className="text-sm font-semibold text-secondary">{label}</span>
      <span className={cn('font-bold tracking-tight tabular-nums', strong ? 'text-3xl' : 'text-2xl')}>{value}</span>
      <span className="flex items-center gap-1 text-[13px] text-secondary">
        {change === null ? (
          t('noPrevious')
        ) : (
          <>
            <span className={cn('inline-flex items-center font-semibold', up ? 'text-success-text' : 'text-error-text')}>
              {up ? <ArrowUpRight className="size-4" /> : <ArrowDownRight className="size-4" />}
              {Math.abs(Math.round(change * 100))} %
            </span>
            {compare}
          </>
        )}
      </span>
    </Card>
  );
}

function HomeCard({ title, href, linkLabel, children }: { title: string; href: string; linkLabel: string; children: ReactNode }) {
  return (
    <Card className="flex flex-col">
      <CardHeader
        title={title}
        action={
          <Link href={href} className="inline-flex items-center gap-1 text-sm font-semibold text-primary hover:underline">
            {linkLabel}
            <ChevronRight className="size-4" />
          </Link>
        }
      />
      {children}
    </Card>
  );
}

function OpenRegistersCard() {
  const t = useTranslations('panel.home.cash');
  const { business, canIn } = useActiveBusiness();
  const branches = useCashBranches();
  const queries = useOpenSessions();
  const relative = useRelativeTime();
  const sessions = queries.flatMap((query) => query.data ?? []);
  const branchName = (id: string) => branches.find((branch) => branch.id === id)?.name ?? '';

  return (
    <HomeCard title={t('title')} href={`/panel/${business.slug}/caja/`} linkLabel={t('link')}>
      {queries.some((query) => query.isPending) ? (
        <p className="text-sm text-secondary">…</p>
      ) : sessions.length === 0 ? (
        <p className="text-sm text-secondary">{t('none')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-divider-soft">
          {sessions.map((session) => (
            <li key={session.id} className="flex items-center justify-between gap-3 py-2.5">
              <span className="flex min-w-0 flex-col">
                <span className="truncate font-semibold">
                  {session.cashRegisterName} · {branchName(session.branchId)}
                </span>
                <span className="truncate text-[13px] text-secondary">
                  {t('opened', { name: session.openedBy, time: relative(session.openedAt) })}
                </span>
              </span>
              <span className="text-right">
                <span className="block font-semibold tabular-nums">{formatMoney(session.summary.sales.total)}</span>
                {canIn('cash.view_expected', session.branchId) && session.expectedAmount !== null && (
                  <span className="block text-[12px] text-secondary">
                    {t('expected', { amount: formatMoney(session.expectedAmount) })}
                  </span>
                )}
              </span>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

/** This month by payment method (and branch), with the gross margin for report.financial (B10). */
function MonthMixCard() {
  const t = useTranslations('panel.home.mix');
  const { business, can } = useActiveBusiness();
  const range = rangeOf('thisMonth', boliviaToday());
  const report = useSalesReport(range, 'day');
  const financial = can('report.financial');
  const margin = useMarginReport(range, 'month', { enabled: financial });
  const rate = margin.data?.totals.rate;

  return (
    <HomeCard title={t('title')} href={`/panel/${business.slug}/reportes/?rango=thisMonth`} linkLabel={t('link')}>
      {report.isPending ? (
        <p className="text-sm text-secondary">…</p>
      ) : (
        <div className="flex flex-col gap-4">
          <BarList
            emptyLabel={t('none')}
            items={(report.data?.byMethod ?? []).slice(0, 4).map((item) => ({ key: item.name, label: item.name, value: item.amount }))}
          />
          {financial && margin.data && margin.data.totals.net > 0 && (
            <p className="border-t border-divider-soft pt-3 text-[15px]">
              {t('margin', {
                margin: formatMoney(margin.data.totals.margin),
                rate: rate === null || rate === undefined ? '—' : `${Math.round(rate * 1000) / 10}%`,
              })}
            </p>
          )}
        </div>
      )}
    </HomeCard>
  );
}

function LowStockCard() {
  const t = useTranslations('panel.home.stock');
  const { business, can } = useActiveBusiness();
  const out = useStock({ stockLevel: 'out', page: 1, limit: 5 });
  const low = useStock({ stockLevel: 'low', page: 1, limit: 5 });
  const rows = [...(out.data?.items ?? []), ...(low.data?.items ?? [])].slice(0, 6);
  const total = (out.data?.total ?? 0) + (low.data?.total ?? 0);

  return (
    <HomeCard
      title={t('title')}
      href={
        can('stock.adjust') || can('purchase.create')
          ? `/panel/${business.slug}/inventario/reposicion/`
          : `/panel/${business.slug}/inventario/?stock=bajo`
      }
      linkLabel={t('link')}
    >
      {out.isPending || low.isPending ? (
        <p className="text-sm text-secondary">…</p>
      ) : rows.length === 0 ? (
        <p className="text-sm text-secondary">{t('none')}</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-divider-soft">
            {rows.map((row) => (
              <li key={row.variantId} className="flex items-center justify-between gap-3 py-2.5">
                <span className="flex min-w-0 flex-col">
                  <span className="truncate font-semibold">{row.productName}</span>
                  {row.variantLabel && <span className="truncate text-[13px] text-secondary">{row.variantLabel}</span>}
                </span>
                <StockPill level={row.stockLevel} stock={row.stock} />
              </li>
            ))}
          </ul>
          {total > rows.length && <p className="mt-2 text-[13px] text-secondary">{t('more', { count: total - rows.length })}</p>}
        </>
      )}
    </HomeCard>
  );
}

/** Purchase orders overdue or due within a week (B9, `/v1/payables`). */
function PayablesCard() {
  const t = useTranslations('panel.home.payables');
  const { business } = useActiveBusiness();
  const payables = usePayables();
  const today = boliviaToday();
  const soon = (payables.data ?? [])
    .flatMap((payable) => payable.orders.map((order) => ({ ...order, supplierName: payable.supplierName })))
    .filter((order) => order.dueDate && daysUntil(order.dueDate, today) <= 7)
    .sort((a, b) => a.dueDate!.localeCompare(b.dueDate!));
  const total = (payables.data ?? []).reduce((sum, payable) => sum + Math.round(payable.due * 100), 0) / 100;

  return (
    <HomeCard title={t('title')} href={`/panel/${business.slug}/compras/por-pagar/`} linkLabel={t('link')}>
      {payables.isPending ? (
        <p className="text-sm text-secondary">…</p>
      ) : soon.length === 0 ? (
        <p className="text-sm text-secondary">{total > 0 ? t('nothingSoon', { total: formatMoney(total) }) : t('none')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-divider-soft">
          {soon.slice(0, 5).map((order) => {
            const days = daysUntil(order.dueDate!, today);
            return (
              <li key={order.id}>
                <Link
                  href={`/panel/${business.slug}/compras/${order.id}/`}
                  className="flex items-center justify-between gap-3 py-2.5 hover:underline"
                >
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">
                      {order.number} · {order.supplierName}
                    </span>
                    <span className={cn('text-[13px]', days < 0 ? 'font-semibold text-error-text' : 'text-secondary')}>
                      {days < 0 ? t('overdue', { count: -days }) : days === 0 ? t('today') : t('dueIn', { count: days })}
                    </span>
                  </span>
                  <span className="font-semibold tabular-nums">{formatMoney(order.due)}</span>
                </Link>
              </li>
            );
          })}
        </ul>
      )}
    </HomeCard>
  );
}

function RecentSalesCard() {
  const t = useTranslations('panel.home.recent');
  const statuses = useTranslations('panel.sales.list.statuses');
  const { business } = useActiveBusiness();
  const dateTime = useDateTime();
  const sales = useSales({ limit: 5 });
  const items = sales.data?.pages[0]?.items ?? [];

  return (
    <HomeCard title={t('title')} href={`/panel/${business.slug}/ventas/`} linkLabel={t('link')}>
      {sales.isPending ? (
        <p className="text-sm text-secondary">…</p>
      ) : items.length === 0 ? (
        <p className="text-sm text-secondary">{t('none')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-divider-soft">
          {items.map((sale) => (
            <li key={sale.id}>
              <Link
                href={`/panel/${business.slug}/ventas/${sale.id}/`}
                className="flex items-center justify-between gap-3 py-2.5 hover:underline"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">
                    {sale.number}
                    {sale.status !== 'completed' && (
                      <StatusPill tone={saleTones[sale.status]} className="ml-2 py-0.5 text-[11px]">
                        {statuses(sale.status)}
                      </StatusPill>
                    )}
                  </span>
                  <span className="truncate text-[13px] text-secondary">
                    {dateTime(sale.soldAt)} · {sale.cashierName}
                  </span>
                </span>
                <span className={cn('font-semibold tabular-nums', sale.status === 'cancelled' && 'text-secondary line-through')}>
                  {formatMoney(sale.total)}
                </span>
              </Link>
            </li>
          ))}
        </ul>
      )}
    </HomeCard>
  );
}

/** Sections the role will get in later phases. */
function ComingCard({ className }: { className?: string }) {
  const t = useTranslations('panel.home');
  const nav = useTranslations('panel.nav.items');
  const { membership, branch } = useActiveBusiness();
  const planned = sectionsFor(membership, branch?.id, { includePlanned: true }).filter((section) => !section.ready);
  if (planned.length === 0) return null;
  return (
    <Card className={className}>
      <CardHeader title={t('comingTitle')} description={t('comingMessage')} />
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
  );
}
