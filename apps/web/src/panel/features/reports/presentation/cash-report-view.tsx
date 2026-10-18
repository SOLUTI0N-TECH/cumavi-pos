'use client';

import {
  cn,
  formatMoney,
  StatCard,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  CardHeader,
} from '@cumavi-pos/ui';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranchNames } from '@/panel/features/inventory/presentation/transfers-view';
import { ExportMenu } from '@/panel/shared/export-menu';
import { LoadError, PageSkeleton } from '@/panel/shared/list-states';
import type { Sheet } from '@/panel/shared/spreadsheet';
import { useDateTime } from '@/panel/shared/use-date-time';
import type { CashReport } from '../domain/report';
import { ReportsLayout } from './reports-layout';
import { useCashReport, useReportFilters } from './use-reports';

const signed = (amount: number) => (amount > 0 ? `+${formatMoney(amount)}` : amount < 0 ? `−${formatMoney(-amount)}` : formatMoney(0));

/** Reportes → Cajas: closings of the range and how their counts went. */
export function CashReportView() {
  const t = useTranslations('panel.reports.cash');
  const { query } = useReportFilters();
  const report = useCashReport(query);
  const branchName = useBranchNames();
  const dateTime = useDateTime();

  const sheets = (data: CashReport): Sheet[] => [
    {
      name: t('sheets.differences'),
      columns: [
        { header: t('columns.closedAt') },
        { header: t('columns.branch') },
        { header: t('columns.register') },
        { header: t('columns.cashier') },
        { header: t('columns.difference'), kind: 'money' },
        { header: t('columns.note') },
      ],
      rows: data.differences.map((item) => [
        dateTime(item.closedAt),
        branchName(item.branchId),
        item.cashRegisterName,
        item.closedBy,
        item.difference,
        item.note,
      ]),
    },
    {
      name: t('sheets.registers'),
      columns: [
        { header: t('columns.branch') },
        { header: t('columns.register') },
        { header: t('columns.closings'), kind: 'number' },
        { header: t('columns.withDifference'), kind: 'number' },
        { header: t('columns.net'), kind: 'money' },
      ],
      rows: data.byRegister.map((item) => [branchName(item.branchId), item.cashRegisterName, item.sessions, item.withDifference, item.net]),
    },
    {
      name: t('sheets.cashiers'),
      columns: [
        { header: t('columns.cashier') },
        { header: t('columns.closings'), kind: 'number' },
        { header: t('columns.withDifference'), kind: 'number' },
        { header: t('columns.shortage'), kind: 'money' },
        { header: t('columns.surplus'), kind: 'money' },
      ],
      rows: data.byCashier.map((item) => [item.name, item.sessions, item.withDifference, item.shortage, item.surplus]),
    },
  ];

  return (
    <ReportsLayout
      tab="cash"
      filters={{ range: true, branch: true }}
      actions={report.data && <ExportMenu fileName="reporte-cajas" sheets={() => sheets(report.data!)} />}
    >
      {report.isPending ? (
        <PageSkeleton blocks={3} />
      ) : report.isError ? (
        <LoadError error={report.error} onRetry={() => report.refetch()} />
      ) : (
        <CashBody report={report.data} />
      )}
    </ReportsLayout>
  );
}

function CashBody({ report }: { report: CashReport }) {
  const t = useTranslations('panel.reports.cash');
  const { business } = useActiveBusiness();
  const branchName = useBranchNames();
  const dateTime = useDateTime();
  const { totals } = report;

  return (
    <div className="flex flex-col gap-5">
      <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <StatCard label={t('kpis.closings')} value={totals.sessions} detail={t('kpis.withDifference', { count: totals.withDifference })} />
        <StatCard label={t('kpis.shortage')} value={<span className={cn(totals.shortage > 0 && 'text-error-text')}>{formatMoney(totals.shortage)}</span>} />
        <StatCard label={t('kpis.surplus')} value={formatMoney(totals.surplus)} />
        <StatCard label={t('kpis.net')} value={signed(totals.net)} />
      </div>

      <div className="grid gap-5 lg:grid-cols-2">
        <section aria-label={t('byCashier')}>
          <CardHeader title={t('byCashier')} className="mb-3" />
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('columns.cashier')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.closings')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.shortage')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.surplus')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {report.byCashier.map((item) => (
                <TableRow key={item.name}>
                  <TableCell>
                    <span className="font-semibold">{item.name}</span>
                    <span className="block text-[13px] text-secondary">{t('kpis.withDifference', { count: item.withDifference })}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{item.sessions}</TableCell>
                  <TableCell className={cn('text-right tabular-nums', item.shortage > 0 && 'font-semibold text-error-text')}>
                    {formatMoney(item.shortage)}
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{formatMoney(item.surplus)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
        <section aria-label={t('byRegister')}>
          <CardHeader title={t('byRegister')} className="mb-3" />
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('columns.register')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.closings')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.net')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {report.byRegister.map((item) => (
                <TableRow key={`${item.branchId}-${item.cashRegisterName}`}>
                  <TableCell>
                    <span className="font-semibold">{item.cashRegisterName}</span>
                    <span className="block text-[13px] text-secondary">{branchName(item.branchId)}</span>
                  </TableCell>
                  <TableCell className="text-right tabular-nums">{item.sessions}</TableCell>
                  <TableCell className={cn('text-right font-semibold tabular-nums', item.net < 0 && 'text-error-text')}>{signed(item.net)}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </section>
      </div>

      <section aria-label={t('differences')}>
        <CardHeader title={t('differences')} description={t('differencesHint')} className="mb-3" />
        {report.differences.length === 0 ? (
          <p className="text-sm text-secondary">{t('noDifferences')}</p>
        ) : (
          <Table>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('columns.closedAt')}</TableHeaderCell>
                <TableHeaderCell>{t('columns.register')}</TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">{t('columns.cashier')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.difference')}</TableHeaderCell>
                <TableHeaderCell className="hidden lg:table-cell">{t('columns.note')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {report.differences.map((item) => (
                <TableRow key={item.id}>
                  <TableCell className="text-[13px] whitespace-nowrap">
                    <Link
                      href={`/panel/${business.slug}/caja/sesiones/${item.id}/?sucursal=${item.branchId}`}
                      className="font-semibold text-primary hover:underline"
                    >
                      {dateTime(item.closedAt)}
                    </Link>
                  </TableCell>
                  <TableCell>
                    {item.cashRegisterName}
                    <span className="block text-[13px] text-secondary">{branchName(item.branchId)}</span>
                  </TableCell>
                  <TableCell className="hidden md:table-cell">{item.closedBy}</TableCell>
                  <TableCell className={cn('text-right font-bold tabular-nums', item.difference < 0 ? 'text-error-text' : 'text-success-text')}>
                    {signed(item.difference)}
                  </TableCell>
                  <TableCell className="hidden text-[13px] text-secondary lg:table-cell">{item.note ?? '—'}</TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        )}
      </section>
    </div>
  );
}
