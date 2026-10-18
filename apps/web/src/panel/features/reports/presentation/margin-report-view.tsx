'use client';

import {
  Card,
  CardHeader,
  formatMoney,
  StatCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Info } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { PeriodChart } from '@/panel/shared/charts';
import { ExportMenu } from '@/panel/shared/export-menu';
import { LoadError, PageSkeleton } from '@/panel/shared/list-states';
import type { Sheet } from '@/panel/shared/spreadsheet';
import type { GroupBy, MarginReport, MarginTotals } from '../domain/report';
import { ReportsLayout } from './reports-layout';
import { useMarginReport, usePeriodLabel, useReportFilters } from './use-reports';

const percent = (rate: number | null) => (rate === null ? '—' : `${Math.round(rate * 1000) / 10}%`);

/** Reportes → Margen (REP-R3, report.financial): net sales minus the costs saved in each sale. */
export function MarginReportView() {
  const t = useTranslations('panel.reports.margin');
  const { query, groupBy } = useReportFilters();
  const report = useMarginReport(query, groupBy);
  const periodLabel = usePeriodLabel();

  const columns = [
    { header: t('columns.net'), kind: 'money' as const },
    { header: t('columns.cost'), kind: 'money' as const },
    { header: t('columns.margin'), kind: 'money' as const },
    { header: t('columns.rate'), kind: 'percent' as const },
  ];
  const values = (item: MarginTotals) => [item.net, item.cost, item.margin, item.rate];
  const sheets = (data: MarginReport): Sheet[] => [
    {
      name: t('sheets.periods'),
      columns: [{ header: t('columns.period') }, ...columns],
      rows: data.series.map((item) => [periodLabel(item.period, groupBy, { long: true }), ...values(item)]),
    },
    {
      name: t('sheets.categories'),
      columns: [{ header: t('columns.category') }, ...columns],
      rows: data.byCategory.map((item) => [item.name, ...values(item)]),
    },
  ];

  return (
    <ReportsLayout
      tab="margin"
      filters={{ range: true, branch: true, groupBy: true }}
      actions={report.data && <ExportMenu fileName="reporte-margen" sheets={() => sheets(report.data!)} />}
    >
      {report.isPending ? (
        <PageSkeleton blocks={3} />
      ) : report.isError ? (
        <LoadError error={report.error} onRetry={() => report.refetch()} />
      ) : (
        <MarginBody report={report.data} groupBy={groupBy} />
      )}
    </ReportsLayout>
  );
}

function MarginBody({ report, groupBy }: { report: MarginReport; groupBy: GroupBy }) {
  const t = useTranslations('panel.reports.margin');
  const { business } = useActiveBusiness();
  const periodLabel = usePeriodLabel();
  const { totals } = report;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('kpis.net')} value={formatMoney(totals.net)} />
        <StatCard label={t('kpis.cost')} value={formatMoney(totals.cost)} />
        <StatCard label={t('kpis.margin')} value={formatMoney(totals.margin)} />
        <StatCard label={t('kpis.rate')} value={percent(totals.rate)} />
      </div>
      {totals.uncostedNet > 0 && (
        <p className="flex flex-wrap items-center gap-2 rounded-2xl bg-info-surface px-4 py-3 text-[15px] text-info-text">
          <Info className="size-5 shrink-0" />
          <span className="flex-1">{t('uncosted', { amount: formatMoney(totals.uncostedNet) })}</span>
          <Link href={`/panel/${business.slug}/productos/`} className="font-semibold underline">
            {t('uncostedLink')}
          </Link>
        </p>
      )}
      <Card>
        <CardHeader title={t('chartTitle')} />
        <PeriodChart
          stacked
          label={t('chartTitle')}
          data={report.series.map((item) => ({ label: periodLabel(item.period, groupBy), cost: item.cost, margin: item.margin }))}
          series={[
            { key: 'cost', label: t('columns.cost'), color: 'var(--color-border-soft)' },
            { key: 'margin', label: t('columns.margin'), color: 'var(--color-success)' },
          ]}
        />
      </Card>
      <section aria-label={t('byCategory')}>
        <CardHeader title={t('byCategory')} className="mb-3" />
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>{t('columns.category')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.net')}</TableHeaderCell>
              <TableHeaderCell className="hidden text-right sm:table-cell">{t('columns.cost')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.margin')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.rate')}</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {report.byCategory.map((item) => (
              <TableRow key={item.categoryId}>
                <TableCell className="font-semibold">{item.name}</TableCell>
                <TableCell className="text-right tabular-nums">{formatMoney(item.net)}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatMoney(item.cost)}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatMoney(item.margin)}</TableCell>
                <TableCell className="text-right tabular-nums">{percent(item.rate)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
