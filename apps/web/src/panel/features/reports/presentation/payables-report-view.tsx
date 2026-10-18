'use client';

import {
  cn,
  EmptyState,
  formatMoney,
  StatCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Wallet } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { ExportMenu } from '@/panel/shared/export-menu';
import { LoadError, PageSkeleton } from '@/panel/shared/list-states';
import { AGING_BUCKETS, type PayablesAging } from '../domain/report';
import { ReportsLayout } from './reports-layout';
import { usePayablesReport } from './use-reports';

/** Reportes → Por pagar (report.financial): balances by supplier and how late they are. */
export function PayablesReportView() {
  const t = useTranslations('panel.reports.payables');
  const report = usePayablesReport();

  const sheets = (data: PayablesAging) => [
    {
      name: t('title'),
      columns: [
        { header: t('columns.supplier') },
        ...AGING_BUCKETS.map((bucket) => ({ header: t(`buckets.${bucket}`), kind: 'money' as const })),
        { header: t('columns.total'), kind: 'money' as const },
      ],
      rows: [
        ...data.bySupplier.map((row) => [row.supplierName, ...AGING_BUCKETS.map((bucket) => row[bucket]), row.total]),
        [t('columns.totals'), ...AGING_BUCKETS.map((bucket) => data.totals[bucket]), data.totals.total],
      ],
    },
  ];

  return (
    <ReportsLayout
      tab="payables"
      filters={{}}
      actions={report.data && <ExportMenu fileName="reporte-por-pagar" sheets={() => sheets(report.data!)} />}
    >
      {report.isPending ? (
        <PageSkeleton blocks={2} />
      ) : report.isError ? (
        <LoadError error={report.error} onRetry={() => report.refetch()} />
      ) : report.data.bySupplier.length === 0 ? (
        <EmptyState icon={<Wallet className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
      ) : (
        <PayablesBody report={report.data} />
      )}
    </ReportsLayout>
  );
}

function PayablesBody({ report }: { report: PayablesAging }) {
  const t = useTranslations('panel.reports.payables');
  const { business, can } = useActiveBusiness();
  const late = (bucket: (typeof AGING_BUCKETS)[number]) => bucket !== 'current';

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        {AGING_BUCKETS.map((bucket) => (
          <StatCard
            key={bucket}
            label={t(`buckets.${bucket}`)}
            value={<span className={cn(late(bucket) && report.totals[bucket] > 0 && 'text-error-text')}>{formatMoney(report.totals[bucket])}</span>}
          />
        ))}
      </div>
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell>{t('columns.supplier')}</TableHeaderCell>
            {AGING_BUCKETS.map((bucket) => (
              <TableHeaderCell key={bucket} className="hidden text-right md:table-cell">
                {t(`buckets.${bucket}`)}
              </TableHeaderCell>
            ))}
            <TableHeaderCell className="text-right">{t('columns.total')}</TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          {report.bySupplier.map((row) => (
            <TableRow key={row.supplierId}>
              <TableCell>
                {can('purchase.view') ? (
                  <Link href={`/panel/${business.slug}/compras/por-pagar/?proveedor=${row.supplierId}`} className="font-semibold hover:underline">
                    {row.supplierName}
                  </Link>
                ) : (
                  <span className="font-semibold">{row.supplierName}</span>
                )}
              </TableCell>
              {AGING_BUCKETS.map((bucket) => (
                <TableCell
                  key={bucket}
                  className={cn('hidden text-right tabular-nums md:table-cell', late(bucket) && row[bucket] > 0 && 'font-semibold text-error-text')}
                >
                  {row[bucket] > 0 ? formatMoney(row[bucket]) : '—'}
                </TableCell>
              ))}
              <TableCell className="text-right font-bold tabular-nums">{formatMoney(row.total)}</TableCell>
            </TableRow>
          ))}
          <TableRow>
            <TableCell className="font-bold">{t('columns.totals')}</TableCell>
            {AGING_BUCKETS.map((bucket) => (
              <TableCell key={bucket} className="hidden text-right font-bold tabular-nums md:table-cell">
                {formatMoney(report.totals[bucket])}
              </TableCell>
            ))}
            <TableCell className="text-right font-bold tabular-nums">{formatMoney(report.totals.total)}</TableCell>
          </TableRow>
        </TableBody>
      </Table>
    </div>
  );
}
