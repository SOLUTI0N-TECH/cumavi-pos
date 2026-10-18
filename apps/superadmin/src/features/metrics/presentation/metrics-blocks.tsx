'use client';

import { Card, CardHeader, Chip, Skeleton, StatCard } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { keepPreviousData, useQuery } from '@tanstack/react-query';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';

import { useSession } from '@/features/session/presentation/session-provider';
import { BarList, ColumnChart } from '@/shared/charts';
import { LoadError } from '@/shared/list-states';
import { useRelativeTime } from '@/shared/use-relative-time';
import { metricsRepository } from '../data';
import type { PlatformMetrics } from '../domain/platform-metrics';

const WEEKS = [8, 12, 26] as const;

function useMetrics(weeks: number) {
  const { api } = useSession();
  const repository = useMemo(() => metricsRepository(api), [api]);
  return useQuery({
    queryKey: ['admin', 'metrics', weeks],
    queryFn: () => repository.get(weeks),
    placeholderData: keepPreviousData,
  });
}

/** Inicio with `platform.metrics.view` (A2, BP3): growth, activity, where and how much. */
export function MetricsBlocks() {
  const t = useTranslations('metrics');
  const [weeks, setWeeks] = useState<number>(12);
  const metrics = useMetrics(weeks);

  if (metrics.isPending) return <Skeleton className="mb-4 h-80 w-full rounded-2xl" />;
  if (metrics.isError) return <LoadError error={metrics.error} onRetry={() => metrics.refetch()} />;
  return <Blocks data={metrics.data} weeks={weeks} onWeeks={setWeeks} title={t('signupsTitle')} />;
}

function Blocks({ data, weeks, onWeeks, title }: { data: PlatformMetrics; weeks: number; onWeeks: (weeks: number) => void; title: string }) {
  const t = useTranslations('metrics');
  const catalogs = useTranslations('catalogs');
  const format = useFormatter();
  const relativeTime = useRelativeTime();
  const percent = (part: number) => (data.activity.active ? `${Math.round((part / data.activity.active) * 100)}%` : '—');

  return (
    <div className="mb-4 flex flex-col gap-4">
      <div className="grid gap-4 lg:grid-cols-3">
        <Card className="lg:col-span-2">
          <CardHeader
            title={title}
            description={t('signupsHint', { week: data.businesses.new7d, month: data.businesses.new30d })}
            action={
              <div className="flex gap-1.5" role="group" aria-label={t('weeks')}>
                {WEEKS.map((value) => (
                  <Chip key={value} className="h-8 px-3 text-[13px]" selected={weeks === value} onClick={() => onWeeks(value)}>
                    {t('weeksOption', { count: value })}
                  </Chip>
                ))}
              </div>
            }
          />
          <ColumnChart
            label={title}
            items={data.signups.map((item) => ({
              key: item.week,
              label: format.dateTime(new Date(`${item.week}T12:00:00Z`), { day: 'numeric', month: 'short', timeZone: 'UTC' }),
              value: item.count,
            }))}
          />
        </Card>
        <Card>
          <CardHeader title={t('activityTitle')} description={t('activityHint', { count: data.activity.active })} />
          <dl className="flex flex-col gap-3 text-[15px]">
            <Stat label={t('selling7d')} value={`${data.activity.selling7d} · ${percent(data.activity.selling7d)}`} />
            <Stat label={t('selling30d')} value={`${data.activity.selling30d} · ${percent(data.activity.selling30d)}`} />
            <Stat label={t('signedIn7d')} value={`${data.activity.signedIn7d} · ${percent(data.activity.signedIn7d)}`} />
          </dl>
        </Card>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <StatCard label={t('sales30d')} value={<span className="text-xl">{formatMoney(data.usage.sales.amount)}</span>} detail={t('salesCount', { count: data.usage.sales.count })} />
        <StatCard label={t('orders30d')} value={<span className="text-xl">{formatMoney(data.usage.orders.amount)}</span>} detail={t('ordersCount', { count: data.usage.orders.count })} />
        <StatCard label={t('onlineStores')} value={data.usage.onlineStores} />
        <StatCard label={t('users')} value={data.users.total} detail={t('usersDetail', { active: data.users.active, recent: data.users.new30d })} />
      </div>

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title={t('byType')} />
          <BarList
            emptyLabel={t('empty')}
            items={data.byType.map((item) => ({ key: item.type, label: catalogs(`businessTypes.${item.type}`), value: item.count }))}
          />
        </Card>
        <Card>
          <CardHeader title={t('byDepartment')} />
          <BarList
            emptyLabel={t('empty')}
            items={data.byDepartment.map((item) => ({ key: item.department, label: catalogs(`departments.${item.department}`), value: item.count }))}
          />
        </Card>
        <Card>
          <CardHeader title={t('recentTitle')} />
          {data.recent.length === 0 ? (
            <p className="text-sm text-secondary">{t('empty')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-divider-soft">
              {data.recent.map((item) => (
                <li key={item.id} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/negocios/${item.id}`} className="truncate font-semibold hover:underline">
                    {item.name}
                  </Link>
                  <span className="text-[13px] whitespace-nowrap text-secondary">{relativeTime(item.lastActivityAt)}</span>
                </li>
              ))}
            </ul>
          )}
        </Card>
      </div>
      <p className="text-[13px] text-secondary">{t('privacy')}</p>
    </div>
  );
}

function Stat({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between gap-3">
      <dt className="text-secondary">{label}</dt>
      <dd className="font-semibold tabular-nums">{value}</dd>
    </div>
  );
}
