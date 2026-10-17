'use client';

import {
  Button,
  Chip,
  cn,
  EmptyState,
  formatMoney,
  Input,
  PageHeader,
  SearchField,
  Select,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Download, Receipt } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranch } from '@/panel/features/branches/presentation/use-branches';
import { csvCell } from '@/panel/features/catalog/domain/export';
import { METHOD_ICONS } from '@/panel/features/payment-methods/presentation/payment-methods-view';
import { usePaymentMethods } from '@/panel/features/payment-methods/presentation/use-payment-methods';
import { boliviaToday } from '@/panel/shared/dates';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { SectionTabs } from '@/panel/shared/section-tabs';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useListParams } from '@/panel/shared/use-list-params';
import { SALE_STATUSES, type SaleListItem, type SaleQuery, type SaleStatus } from '../domain/sale';
import { useSales, useSalesRepository } from './use-sales';

const PAGE_SIZE = 30;
const MAX_EXPORT = 3000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const QUICK_RANGES = { hoy: 0, '7d': 6, '30d': 29 } as const;
type QuickRange = keyof typeof QUICK_RANGES | 'todo';

export const saleTones: Record<SaleStatus, 'success' | 'warning' | 'error' | 'neutral'> = {
  completed: 'success',
  partially_returned: 'warning',
  returned: 'neutral',
  cancelled: 'error',
};

/** Header of the Ventas pages: Ventas | Devoluciones. */
export function SalesLayout({ description, children }: { description?: ReactNode; children: ReactNode }) {
  const t = useTranslations('panel.sales');
  const { business, can } = useActiveBusiness();
  const base = `/panel/${business.slug}/ventas/`;
  return (
    <>
      <PageHeader title={t('title')} description={description} />
      {can('sale.view_all') && (
        <SectionTabs
          label={t('tabsLabel')}
          tabs={[
            { key: 'sales', href: base, label: t('tabs.sales') },
            { key: 'returns', href: `${base}devoluciones/`, label: t('tabs.returns') },
          ]}
        />
      )}
      {children}
    </>
  );
}

/** The dates of the filter: a quick range, explicit dates, or the last 7 days by default. */
function useDateRange(params: ReturnType<typeof useListParams>) {
  const from = params.get('desde');
  const to = params.get('hasta');
  const range = params.get('rango') as QuickRange | undefined;
  if (from || to) {
    return {
      range: undefined,
      from: from && DATE_PATTERN.test(from) ? from : undefined,
      to: to && DATE_PATTERN.test(to) ? to : undefined,
    };
  }
  if (range === 'todo') return { range, from: undefined, to: undefined };
  const quick: keyof typeof QUICK_RANGES = range && range in QUICK_RANGES ? (range as keyof typeof QUICK_RANGES) : '7d';
  return { range: quick, from: boliviaToday(QUICK_RANGES[quick]), to: boliviaToday() };
}

/** Ventas (N5): history of the active branch with filters, totals and CSV. */
export function SalesView() {
  const t = useTranslations('panel.sales.list');
  const common = useTranslations('panel.common');
  const { branch, can } = useActiveBusiness();
  const params = useListParams();
  const methods = usePaymentMethods();
  const registers = useBranch(branch?.id ?? '', { enabled: can('sale.view_all') });
  const dates = useDateRange(params);
  const status = SALE_STATUSES.find((candidate) => candidate === params.get('estado'));
  const query: Omit<SaleQuery, 'cursor'> = {
    from: dates.from,
    to: dates.to,
    status,
    paymentMethodId: params.get('metodo'),
    cashRegisterId: params.get('caja'),
    number: params.q || undefined,
    limit: PAGE_SIZE,
  };
  const sales = useSales(query);
  const items = sales.data?.pages.flatMap((page) => page.items) ?? [];
  const totals = sales.data?.pages[0]?.totals;

  return (
    <RequirePermission anyOf={['sale.view_own', 'sale.view_all']}>
      <SalesLayout
        description={
          branch
            ? can('sale.view_all')
              ? t('description', { branch: branch.name })
              : t('descriptionOwn', { branch: branch.name })
            : undefined
        }
      >
        <div className="mb-4 flex flex-col gap-3">
          <div className="flex flex-wrap items-end gap-3">
            <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('period')}>
              {(['hoy', '7d', '30d', 'todo'] as const).map((value) => (
                <Chip
                  key={value}
                  className="h-9 text-sm"
                  selected={dates.range === value}
                  onClick={() => params.setFilters({ rango: value === '7d' ? undefined : value, desde: undefined, hasta: undefined })}
                >
                  {t(`ranges.${value}`)}
                </Chip>
              ))}
            </div>
            <DateFilter key={`from-${dates.from}`} label={t('from')} value={dates.from} max={dates.to} onChange={(value) => params.setFilters({ desde: value, hasta: dates.to, rango: undefined })} />
            <DateFilter key={`to-${dates.to}`} label={t('to')} value={dates.to} min={dates.from} onChange={(value) => params.setFilters({ hasta: value, desde: dates.from, rango: undefined })} />
          </div>
          <div className="flex flex-col gap-3 md:flex-row">
            <SearchField
              value={params.searchText}
              onValueChange={params.setSearchText}
              label={t('numberLabel')}
              placeholder={t('numberPlaceholder')}
              clearLabel={common('clearSearch')}
              inputMode="numeric"
              className="md:w-56"
            />
            <Select
              aria-label={t('method')}
              value={query.paymentMethodId ?? ''}
              onChange={(event) => params.setFilters({ metodo: event.target.value || undefined })}
              className="md:w-52"
            >
              <option value="">{t('allMethods')}</option>
              {methods.data?.map((method) => (
                <option key={method.id} value={method.id}>
                  {method.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t('status')}
              value={status ?? ''}
              onChange={(event) => params.setFilters({ estado: event.target.value || undefined })}
              className="md:w-52"
            >
              <option value="">{t('allStatuses')}</option>
              {SALE_STATUSES.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {t(`statuses.${candidate}`)}
                </option>
              ))}
            </Select>
            {can('sale.view_all') && (registers.data?.cashRegisters.length ?? 0) > 1 && (
              <Select
                aria-label={t('register')}
                value={query.cashRegisterId ?? ''}
                onChange={(event) => params.setFilters({ caja: event.target.value || undefined })}
                className="md:w-44"
              >
                <option value="">{t('allRegisters')}</option>
                {registers.data?.cashRegisters.map((register) => (
                  <option key={register.id} value={register.id}>
                    {register.name}
                  </option>
                ))}
              </Select>
            )}
            <div className="flex-1" />
            <ExportButton query={query} />
          </div>
        </div>

        {totals && (
          <dl className="mb-4 grid grid-cols-2 gap-3 rounded-2xl border border-divider bg-surface p-4 sm:grid-cols-4">
            <Total label={t('totals.count')} value={String(totals.count)} />
            <Total label={t('totals.total')} value={formatMoney(totals.total)} />
            <Total label={t('totals.refunded')} value={totals.refunded ? `−${formatMoney(totals.refunded)}` : formatMoney(0)} />
            <Total label={t('totals.net')} value={formatMoney(totals.net)} strong />
          </dl>
        )}

        {sales.isPending ? (
          <PageSkeleton blocks={2} />
        ) : sales.isError ? (
          <LoadError error={sales.error} onRetry={() => sales.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState icon={<Receipt className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
        ) : (
          <>
            <Table aria-busy={sales.isFetching}>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('columns.number')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.date')}</TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">{t('columns.cashier')}</TableHeaderCell>
                  <TableHeaderCell className="hidden md:table-cell">{t('columns.customer')}</TableHeaderCell>
                  <TableHeaderCell className="hidden sm:table-cell">{t('columns.methods')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.total')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((sale) => (
                  <SaleRow key={sale.id} sale={sale} />
                ))}
              </TableBody>
            </Table>
            {sales.hasNextPage && (
              <div className="flex justify-center pt-4">
                <Button variant="secondary" loading={sales.isFetchingNextPage} onClick={() => sales.fetchNextPage()}>
                  {t('more')}
                </Button>
              </div>
            )}
          </>
        )}
      </SalesLayout>
    </RequirePermission>
  );
}

function DateFilter({
  label,
  value,
  min,
  max,
  onChange,
}: {
  label: string;
  value: string | undefined;
  min?: string;
  max?: string;
  onChange: (value: string | undefined) => void;
}) {
  // Typing a date fires partial values; apply it once it is a whole date.
  // The parent remounts it (key) when the filter changes elsewhere.
  const [text, setText] = useState(value ?? '');
  return (
    <label className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <Input
        type="date"
        className="h-9"
        value={text}
        min={min}
        max={max}
        onChange={(event) => {
          setText(event.target.value);
          if (!event.target.value || DATE_PATTERN.test(event.target.value)) onChange(event.target.value || undefined);
        }}
      />
    </label>
  );
}

function Total({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] text-secondary">{label}</dt>
      <dd className={cn('tabular-nums', strong ? 'text-lg font-bold' : 'font-semibold')}>{value}</dd>
    </div>
  );
}

function SaleRow({ sale }: { sale: SaleListItem }) {
  const t = useTranslations('panel.sales.list');
  const { business } = useActiveBusiness();
  const dateTime = useDateTime();
  const cancelled = sale.status === 'cancelled';
  return (
    <TableRow className={cn(cancelled && 'text-secondary')}>
      <TableCell>
        <Link href={`/panel/${business.slug}/ventas/${sale.id}/`} className="font-bold hover:underline">
          {sale.number}
        </Link>
      </TableCell>
      <TableCell className="text-[13px] whitespace-nowrap">{dateTime(sale.soldAt)}</TableCell>
      <TableCell className="hidden text-[13px] lg:table-cell">
        {sale.cashierName}
        <span className="block text-secondary">{sale.cashRegisterName}</span>
      </TableCell>
      <TableCell className="hidden text-[13px] md:table-cell">{sale.customerName ?? '—'}</TableCell>
      <TableCell className="hidden sm:table-cell">
        <span className="flex flex-wrap gap-2 text-[13px]">
          {sale.methods.map((method) => {
            const Icon = METHOD_ICONS[method.type];
            return (
              <span key={method.name} className="inline-flex items-center gap-1">
                <Icon className="size-3.5 text-secondary" />
                {method.name}
              </span>
            );
          })}
        </span>
      </TableCell>
      <TableCell>
        <StatusPill tone={saleTones[sale.status]} className="whitespace-nowrap">
          {t(`statuses.${sale.status}`)}
        </StatusPill>
      </TableCell>
      <TableCell className={cn('text-right font-semibold whitespace-nowrap tabular-nums', cancelled && 'line-through')}>
        {formatMoney(sale.total)}
        {sale.refunded > 0 && (
          <span className="block text-[12px] font-normal text-error-text">−{formatMoney(sale.refunded)}</span>
        )}
      </TableCell>
    </TableRow>
  );
}

function ExportButton({ query }: { query: Omit<SaleQuery, 'cursor'> }) {
  const t = useTranslations('panel.sales.list');
  const errorText = useErrorText();
  const dateTime = useDateTime();
  const { business, branch } = useActiveBusiness();
  const { repository } = useSalesRepository();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    setBusy(true);
    try {
      const items: SaleListItem[] = [];
      let cursor: string | undefined;
      do {
        const page = await repository.list({ ...query, limit: 200, cursor });
        items.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor && items.length < MAX_EXPORT);
      const amount = (value: number) => value.toFixed(2).replace('.', ',');
      const header = [
        t('columns.number'),
        t('columns.date'),
        t('columns.register'),
        t('columns.cashier'),
        t('columns.customer'),
        t('columns.methods'),
        t('columns.status'),
        t('columns.total'),
        t('columns.refunded'),
      ];
      const rows = items.map((sale) => [
        sale.number,
        dateTime(sale.soldAt),
        sale.cashRegisterName,
        sale.cashierName,
        sale.customerName ?? '',
        sale.methods.map((method) => method.name).join(' + '),
        t(`statuses.${sale.status}`),
        amount(sale.total),
        amount(sale.refunded),
      ]);
      const csv = `﻿${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `ventas-${business.slug}-${branch?.code ?? ''}-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t('exported'));
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button variant="secondary" size="sm" loading={busy} onClick={exportCsv} className="self-start md:self-center">
      <Download className="size-4" />
      {t('export')}
    </Button>
  );
}
