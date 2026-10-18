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
import { useTranslations } from 'next-intl';

import { useBranchNames } from '@/panel/features/inventory/presentation/transfers-view';
import { BarList } from '@/panel/shared/charts';
import { ExportMenu } from '@/panel/shared/export-menu';
import { LoadError, PageSkeleton } from '@/panel/shared/list-states';
import type { Sheet } from '@/panel/shared/spreadsheet';
import type { InventoryReport, StockValue } from '../domain/report';
import { ReportsLayout } from './reports-layout';
import { useInventoryReport, useReportFilters } from './use-reports';

/** Reportes → Inventario (REP-R3, report.financial): what today's stock is worth. */
export function InventoryReportView() {
  const t = useTranslations('panel.reports.inventory');
  const { query } = useReportFilters();
  const report = useInventoryReport(query.branchId);
  const branchName = useBranchNames();

  const columns = [
    { header: t('columns.units'), kind: 'number' as const },
    { header: t('columns.costValue'), kind: 'money' as const },
    { header: t('columns.retailValue'), kind: 'money' as const },
    { header: t('columns.uncosted'), kind: 'number' as const },
  ];
  const values = (item: StockValue) => [item.units, item.costValue, item.retailValue, item.uncostedUnits];
  const sheets = (data: InventoryReport): Sheet[] => [
    { name: t('sheets.categories'), columns: [{ header: t('columns.category') }, ...columns], rows: data.byCategory.map((item) => [item.name, ...values(item)]) },
    { name: t('sheets.branches'), columns: [{ header: t('columns.branch') }, ...columns], rows: data.byBranch.map((item) => [branchName(item.branchId), ...values(item)]) },
  ];

  return (
    <ReportsLayout
      tab="inventory"
      filters={{ branch: true }}
      actions={report.data && <ExportMenu fileName="reporte-inventario" sheets={() => sheets(report.data!)} />}
    >
      {report.isPending ? (
        <PageSkeleton blocks={3} />
      ) : report.isError ? (
        <LoadError error={report.error} onRetry={() => report.refetch()} />
      ) : (
        <InventoryBody report={report.data} showBranches={!query.branchId} />
      )}
    </ReportsLayout>
  );
}

function InventoryBody({ report, showBranches }: { report: InventoryReport; showBranches: boolean }) {
  const t = useTranslations('panel.reports.inventory');
  const branchName = useBranchNames();
  const { totals } = report;
  const potential = Math.round((totals.retailValue - totals.costValue) * 100) / 100;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('kpis.units')} value={totals.units} />
        <StatCard label={t('kpis.costValue')} value={formatMoney(totals.costValue)} detail={t('kpis.costHint')} />
        <StatCard label={t('kpis.retailValue')} value={formatMoney(totals.retailValue)} />
        <StatCard label={t('kpis.potential')} value={formatMoney(potential)} detail={t('kpis.potentialHint')} />
      </div>
      {totals.uncostedUnits > 0 && (
        <p className="flex items-center gap-2 rounded-2xl bg-info-surface px-4 py-3 text-[15px] text-info-text">
          <Info className="size-5 shrink-0" />
          {t('uncosted', { count: totals.uncostedUnits })}
        </p>
      )}
      <div className="grid gap-5 lg:grid-cols-2">
        {showBranches && report.byBranch.length > 1 && (
          <Card>
            <CardHeader title={t('byBranch')} />
            <BarList
              emptyLabel={t('empty')}
              items={report.byBranch.map((item) => ({
                key: item.branchId,
                label: branchName(item.branchId),
                value: item.costValue,
                detail: t('unitsShort', { count: item.units }),
              }))}
            />
          </Card>
        )}
        <Card className={showBranches && report.byBranch.length > 1 ? undefined : 'lg:col-span-2'}>
          <CardHeader title={t('byCategory')} />
          <BarList
            emptyLabel={t('empty')}
            items={report.byCategory.map((item) => ({ key: item.categoryId, label: item.name, value: item.costValue, detail: t('unitsShort', { count: item.units }) }))}
          />
        </Card>
      </div>
      <section aria-label={t('tableTitle')}>
        <CardHeader title={t('tableTitle')} className="mb-3" />
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>{t('columns.category')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.units')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.costValue')}</TableHeaderCell>
              <TableHeaderCell className="hidden text-right sm:table-cell">{t('columns.retailValue')}</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {report.byCategory.map((item) => (
              <TableRow key={item.categoryId}>
                <TableCell className="font-semibold">{item.name}</TableCell>
                <TableCell className="text-right tabular-nums">{item.units}</TableCell>
                <TableCell className="text-right font-semibold tabular-nums">{formatMoney(item.costValue)}</TableCell>
                <TableCell className="hidden text-right tabular-nums sm:table-cell">{formatMoney(item.retailValue)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </section>
    </div>
  );
}
