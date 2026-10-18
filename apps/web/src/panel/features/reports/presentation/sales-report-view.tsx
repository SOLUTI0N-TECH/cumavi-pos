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
import { useTranslations } from 'next-intl';

import { useBranchNames } from '@/panel/features/inventory/presentation/transfers-view';
import { BarList, PeriodChart } from '@/panel/shared/charts';
import { ExportMenu } from '@/panel/shared/export-menu';
import { LoadError, PageSkeleton } from '@/panel/shared/list-states';
import type { Sheet } from '@/panel/shared/spreadsheet';
import type { GroupBy, SalesReport } from '../domain/report';
import { ReportsLayout } from './reports-layout';
import { usePeriodLabel, useReportFilters, useSalesReport } from './use-reports';

/** Reportes → Ventas (REP-R1, REP-R2): how much was sold, when, how it was paid and by whom. */
export function SalesReportView() {
  const t = useTranslations('panel.reports.sales');
  const { query, groupBy } = useReportFilters();
  const report = useSalesReport(query, groupBy);
  const periodLabel = usePeriodLabel();
  const branchName = useBranchNames();
  const methodTypes = useTranslations('panel.paymentMethods.types');

  const sheets = (data: SalesReport): Sheet[] => [
    {
      name: t('sheets.periods'),
      columns: [{ header: t('columns.period') }, { header: t('columns.sales'), kind: 'number' }, { header: t('columns.net'), kind: 'money' }],
      rows: data.series.map((item) => [periodLabel(item.period, groupBy, { long: true }), item.count, item.net]),
    },
    {
      name: t('sheets.methods'),
      columns: [{ header: t('columns.method') }, { header: t('columns.type') }, { header: t('columns.payments'), kind: 'number' }, { header: t('columns.amount'), kind: 'money' }],
      rows: data.byMethod.map((item) => [item.name, methodTypes(item.type), item.count, item.amount]),
    },
    {
      name: t('sheets.branches'),
      columns: [{ header: t('columns.branch') }, { header: t('columns.sales'), kind: 'number' }, { header: t('columns.net'), kind: 'money' }],
      rows: data.byBranch.map((item) => [branchName(item.branchId), item.count, item.net]),
    },
    {
      name: t('sheets.sellers'),
      columns: [{ header: t('columns.seller') }, { header: t('columns.sales'), kind: 'number' }, { header: t('columns.net'), kind: 'money' }],
      rows: data.bySeller.map((item) => [item.name, item.count, item.net]),
    },
    {
      name: t('sheets.categories'),
      columns: [{ header: t('columns.category') }, { header: t('columns.units'), kind: 'number' }, { header: t('columns.net'), kind: 'money' }],
      rows: data.byCategory.map((item) => [item.name, item.units, item.net]),
    },
    {
      name: t('sheets.totals'),
      columns: [{ header: t('columns.concept') }, { header: t('columns.value'), kind: 'money' }],
      rows: [
        [t('kpis.gross'), data.totals.gross],
        [t('kpis.discounts'), data.totals.discounts],
        [t('kpis.refunds'), data.totals.refunds],
        [t('kpis.net'), data.totals.net],
        [t('kpis.count'), data.totals.count],
        [t('kpis.average'), data.totals.average],
      ],
    },
  ];

  return (
    <ReportsLayout
      tab="sales"
      filters={{ range: true, branch: true, groupBy: true }}
      actions={report.data && <ExportMenu fileName="reporte-ventas" sheets={() => sheets(report.data!)} />}
    >
      {report.isPending ? (
        <PageSkeleton blocks={3} />
      ) : report.isError ? (
        <LoadError error={report.error} onRetry={() => report.refetch()} />
      ) : (
        <SalesReportBody report={report.data} groupBy={groupBy} showBranches={!query.branchId} />
      )}
    </ReportsLayout>
  );
}

function SalesReportBody({ report, groupBy, showBranches }: { report: SalesReport; groupBy: GroupBy; showBranches: boolean }) {
  const t = useTranslations('panel.reports.sales');
  const periodLabel = usePeriodLabel();
  const branchName = useBranchNames();
  const { totals } = report;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('kpis.net')} value={formatMoney(totals.net)} detail={t('kpis.netDetail', { gross: formatMoney(totals.gross), discounts: formatMoney(totals.discounts) })} />
        <StatCard label={t('kpis.count')} value={totals.count} detail={t('kpis.units', { count: totals.units })} />
        <StatCard label={t('kpis.average')} value={formatMoney(totals.average)} />
        <StatCard
          label={t('kpis.refunds')}
          value={formatMoney(totals.refunds)}
          detail={totals.cancelledCount > 0 ? t('kpis.cancelled', { count: totals.cancelledCount, total: formatMoney(totals.cancelledTotal) }) : undefined}
        />
      </div>

      <Card>
        <CardHeader title={t('chartTitle')} description={t('chartHint')} />
        <PeriodChart
          label={t('chartTitle')}
          data={report.series.map((item) => ({ label: periodLabel(item.period, groupBy), net: item.net }))}
          series={[{ key: 'net', label: t('columns.net'), color: 'var(--color-ink)' }]}
        />
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('byMethod')} description={t('byMethodHint')} />
          <BarList
            emptyLabel={t('empty')}
            items={report.byMethod.map((item) => ({ key: item.name, label: item.name, value: item.amount, detail: t('payments', { count: item.count }) }))}
          />
        </Card>
        {showBranches && report.byBranch.length > 1 ? (
          <Card>
            <CardHeader title={t('byBranch')} />
            <BarList
              emptyLabel={t('empty')}
              items={report.byBranch.map((item) => ({ key: item.branchId, label: branchName(item.branchId), value: item.net, detail: t('salesCount', { count: item.count }) }))}
            />
          </Card>
        ) : (
          <Card>
            <CardHeader title={t('byCategory')} />
            <BarList
              emptyLabel={t('empty')}
              items={report.byCategory.map((item) => ({ key: item.categoryId, label: item.name, value: item.net, detail: t('unitsShort', { count: item.units }) }))}
            />
          </Card>
        )}
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-label={t('bySeller')}>
          <CardHeader title={t('bySeller')} className="mb-3" />
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('columns.seller')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.sales')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.net')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {report.bySeller.map((item) => (
                <TableRow key={item.name}>
                  <TableCell className="font-semibold">{item.name}</TableCell>
                  <TableCell className="text-right tabular-nums">{item.count}</TableCell>
                  <TableCell className="text-right font-semibold tabular-nums">{formatMoney(item.net)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
        {showBranches && report.byBranch.length > 1 && (
          <section aria-label={t('byCategory')}>
            <CardHeader title={t('byCategory')} className="mb-3" />
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('columns.category')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.units')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.net')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {report.byCategory.map((item) => (
                  <TableRow key={item.categoryId}>
                    <TableCell className="font-semibold">{item.name}</TableCell>
                    <TableCell className="text-right tabular-nums">{item.units}</TableCell>
                    <TableCell className="text-right font-semibold tabular-nums">{formatMoney(item.net)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </section>
        )}
      </div>
    </div>
  );
}
