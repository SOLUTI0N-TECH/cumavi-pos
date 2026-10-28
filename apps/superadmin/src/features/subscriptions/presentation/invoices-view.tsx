'use client';

import {
  Button,
  Chip,
  EmptyState,
  pageCountOf,
  Pagination,
  SearchField,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { Download, ReceiptText } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { csvMoney, downloadCsv, toCsv } from '@/shared/csv';
import { ListSkeleton, LoadError } from '@/shared/list-states';
import { useErrorText } from '@/shared/use-error-text';
import { useListParams } from '@/shared/use-list-params';
import { INVOICE_FILTERS, type InvoiceQuery, type SubscriptionInvoice } from '../domain/subscription';
import { InvoiceStatusPill, useSubscriptionDate } from './subscription-format';
import { useInvoices, useSubscriptionsRepository } from './use-subscriptions';

const PAGE_SIZE = 25;

/** /suscripciones/cobros: every charge of the platform, newest first. */
export function InvoicesView() {
  const t = useTranslations('invoices');
  const common = useTranslations('common');
  const list = useListParams(INVOICE_FILTERS);
  const filters: Omit<InvoiceQuery, 'page' | 'limit'> = { q: list.q || undefined, status: list.status };
  const query = useInvoices({ ...filters, page: list.page, limit: PAGE_SIZE });
  const filtered = Boolean(list.q || list.status);

  return (
    <>
      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchField
          className="lg:max-w-md"
          value={list.searchText}
          onValueChange={list.setSearchText}
          label={t('searchLabel')}
          clearLabel={common('clear')}
          placeholder={t('searchPlaceholder')}
        />
        <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('columns.status')}>
          <Chip selected={!list.status} onClick={() => list.setStatus(undefined)}>
            {t('filters.all')}
          </Chip>
          {INVOICE_FILTERS.map((status) => (
            <Chip key={status} selected={list.status === status} onClick={() => list.setStatus(status)}>
              {t(`filters.${status}`)}
            </Chip>
          ))}
        </div>
        <div className="lg:ml-auto">
          <ExportButton filters={filters} />
        </div>
      </div>

      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          dashed={filtered}
          icon={<ReceiptText className="size-7" />}
          title={t('emptyTitle')}
          message={filtered ? t('emptyFiltered') : t('emptyMessage')}
        />
      ) : (
        <div className={query.isFetching ? 'opacity-70 transition-opacity' : undefined}>
          <p className="mb-3 text-sm text-secondary">
            {t('total', { count: query.data.total, amount: formatMoney(query.data.totalAmount) })}
          </p>
          <InvoicesTable invoices={query.data.items} />
          <Pagination
            page={query.data.page}
            pageCount={pageCountOf(query.data.total, query.data.limit)}
            onPageChange={list.setPage}
            summary={common('page', { page: query.data.page, pages: pageCountOf(query.data.total, query.data.limit) })}
            previousLabel={common('previous')}
            nextLabel={common('next')}
          />
        </div>
      )}
    </>
  );
}

/** Period, amount, status and the date that matters for each charge; also used in a subscription's detail. */
export function InvoicesTable({ invoices, showBusiness = true }: { invoices: SubscriptionInvoice[]; showBusiness?: boolean }) {
  const t = useTranslations('invoices');
  const router = useRouter();

  return (
    <>
      <div className="hidden md:block">
        <Table>
          <TableHead>
            <tr>
              <TableHeaderCell>{t('columns.number')}</TableHeaderCell>
              {showBusiness && <TableHeaderCell>{t('columns.business')}</TableHeaderCell>}
              <TableHeaderCell>{t('columns.period')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.amount')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.date')}</TableHeaderCell>
            </tr>
          </TableHead>
          <TableBody>
            {invoices.map((invoice) => (
              <TableRow
                key={invoice.id}
                className={showBusiness ? 'cursor-pointer' : undefined}
                onClick={showBusiness ? () => router.push(`/suscripciones/${invoice.businessId}`) : undefined}
              >
                <TableCell className="font-semibold whitespace-nowrap">{invoice.number}</TableCell>
                {showBusiness && (
                  <TableCell>
                    <Link
                      href={`/suscripciones/${invoice.businessId}`}
                      className="font-semibold hover:underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {invoice.businessName}
                    </Link>
                  </TableCell>
                )}
                <TableCell>
                  <Period invoice={invoice} />
                </TableCell>
                <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatMoney(invoice.amount)}</TableCell>
                <TableCell>
                  <InvoiceStatusPill invoice={invoice} />
                </TableCell>
                <TableCell className="text-secondary">
                  <InvoiceDate invoice={invoice} />
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <ul className="flex flex-col gap-2 md:hidden">
        {invoices.map((invoice) => (
          <li key={invoice.id} className="rounded-2xl border border-divider bg-surface p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="flex min-w-0 flex-col gap-1">
                <span className="font-semibold">
                  {invoice.number}
                  {showBusiness && (
                    <>
                      {' · '}
                      <Link href={`/suscripciones/${invoice.businessId}`} className="hover:underline">
                        {invoice.businessName}
                      </Link>
                    </>
                  )}
                </span>
                <span className="text-[13px] text-secondary">
                  <Period invoice={invoice} />
                </span>
                <span className="text-[13px] text-secondary">
                  <InvoiceDate invoice={invoice} />
                </span>
              </div>
              <div className="flex shrink-0 flex-col items-end gap-1">
                <span className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(invoice.amount)}</span>
                <InvoiceStatusPill invoice={invoice} />
              </div>
            </div>
          </li>
        ))}
      </ul>
    </>
  );
}

function Period({ invoice }: { invoice: SubscriptionInvoice }) {
  const t = useTranslations('invoices');
  const date = useSubscriptionDate();
  const months = Math.max(1, Math.round((Date.parse(invoice.periodEnd) - Date.parse(invoice.periodStart)) / (30.4 * 24 * 60 * 60 * 1000)));
  return (
    <>
      <span className="block whitespace-nowrap">{t('period', { from: date(invoice.periodStart), to: date(invoice.periodEnd) })}</span>
      <span className="text-[13px] text-secondary">
        {[t('months', { months }), invoice.note].filter(Boolean).join(' · ')}
      </span>
    </>
  );
}

function InvoiceDate({ invoice }: { invoice: SubscriptionInvoice }) {
  const t = useTranslations('invoices');
  const catalogs = useTranslations('catalogs');
  const date = useSubscriptionDate();
  if (invoice.status === 'paid') {
    return (
      <>
        <span className="block">{t('paidOn', { date: date(invoice.paidAt!), method: catalogs(`billingMethods.${invoice.method!}`) })}</span>
        {(invoice.reference || invoice.recordedBy) && (
          <span className="text-[13px]">{[invoice.reference, invoice.recordedBy].filter(Boolean).join(' · ')}</span>
        )}
      </>
    );
  }
  if (invoice.status === 'void') {
    return (
      <>
        <span className="block">{t('voidedOn', { date: date(invoice.voidedAt!), cause: catalogs(`voidCauses.${invoice.voidCause ?? 'manual'}`) })}</span>
        {invoice.voidReason && <span className="text-[13px]">{invoice.voidReason}</span>}
      </>
    );
  }
  return <span className="whitespace-nowrap">{t('dueOn', { date: date(invoice.dueAt) })}</span>;
}

/** CSV of every charge that matches the filters, for the accountant. */
function ExportButton({ filters }: { filters: Omit<InvoiceQuery, 'page' | 'limit'> }) {
  const t = useTranslations('invoices');
  const catalogs = useTranslations('catalogs');
  const errorText = useErrorText();
  const repository = useSubscriptionsRepository();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    setBusy(true);
    try {
      const invoices: SubscriptionInvoice[] = [];
      for (let page = 1; page <= 100; page += 1) {
        const result = await repository.listInvoices({ ...filters, page, limit: 100 });
        invoices.push(...result.items);
        if (invoices.length >= result.total) break;
      }
      const day = (iso: string | null) => iso?.slice(0, 10) ?? '';
      const header = (['number', 'business', 'plan', 'months', 'from', 'to', 'amount', 'status', 'issued', 'due', 'paid', 'method', 'reference', 'recordedBy'] as const).map(
        (key) => t(`csv.${key}`),
      );
      const rows = invoices.map((invoice) => [
        invoice.number,
        invoice.businessName,
        invoice.planName,
        String(invoice.periods),
        day(invoice.periodStart),
        day(invoice.periodEnd),
        csvMoney(invoice.amount),
        catalogs(`invoiceStatus.${invoice.status === 'paid' && invoice.method === 'courtesy' ? 'courtesy' : invoice.status}`),
        day(invoice.issuedAt),
        day(invoice.dueAt),
        day(invoice.paidAt),
        invoice.method ? catalogs(`billingMethods.${invoice.method}`) : '',
        invoice.reference ?? '',
        invoice.recordedBy ?? '',
      ]);
      downloadCsv('cobros', toCsv([header, ...rows]));
      toast.success(t('exported', { count: invoices.length }));
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" variant="secondary" loading={busy} onClick={exportCsv}>
      <Download className="size-4" />
      {t('export')}
    </Button>
  );
}
