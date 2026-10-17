'use client';

import {
  Button,
  EmptyState,
  formatMoney,
  PageHeader,
  pageCountOf,
  Pagination,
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
import { Download, MessageCircle, Plus, Users } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { csvCell } from '@/panel/features/catalog/domain/export';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useListParams } from '@/panel/shared/use-list-params';
import { useRelativeTime } from '@/panel/shared/use-relative-time';
import { type Customer, CUSTOMER_SORTS, type CustomerQuery, whatsappLink } from '../domain/customer';
import { CustomerDialog } from './customer-dialog';
import { useCustomers, useCustomersRepository } from './use-customers';

const PAGE_SIZE = 25;

/** Clientes (N6): customers of the business with what they bought. */
export function CustomersView() {
  const t = useTranslations('panel.customers.list');
  const common = useTranslations('panel.common');
  const router = useRouter();
  const { business, can } = useActiveBusiness();
  const params = useListParams();
  const [creating, setCreating] = useState(false);
  const sort = CUSTOMER_SORTS.find((candidate) => candidate === params.get('orden')) ?? 'recent';
  const query: CustomerQuery = { q: params.q || undefined, sort, page: params.page, limit: PAGE_SIZE };
  const customers = useCustomers(query);
  const pageCount = customers.data ? pageCountOf(customers.data.total, PAGE_SIZE) : 1;

  return (
    <RequirePermission anyOf={['customer.view']}>
      <PageHeader
        title={t('title')}
        description={customers.data ? t('count', { count: customers.data.total }) : t('description')}
        actions={
          <>
            <ExportButton query={query} />
            {can('customer.manage') && (
              <Button size="sm" onClick={() => setCreating(true)}>
                <Plus className="size-4" />
                {t('new')}
              </Button>
            )}
          </>
        }
      />
      <div className="mb-4 flex flex-col gap-3 md:flex-row">
        <SearchField
          value={params.searchText}
          onValueChange={params.setSearchText}
          label={t('searchLabel')}
          placeholder={t('searchPlaceholder')}
          clearLabel={common('clearSearch')}
          className="md:flex-1"
        />
        <Select
          aria-label={t('sort')}
          value={sort}
          onChange={(event) => params.setFilters({ orden: event.target.value === 'recent' ? undefined : event.target.value })}
          className="md:w-60"
        >
          {CUSTOMER_SORTS.map((candidate) => (
            <option key={candidate} value={candidate}>
              {t(`sorts.${candidate}`)}
            </option>
          ))}
        </Select>
      </div>

      {customers.isPending ? (
        <PageSkeleton blocks={2} />
      ) : customers.isError ? (
        <LoadError error={customers.error} onRetry={() => customers.refetch()} />
      ) : customers.data.items.length === 0 ? (
        <EmptyState
          icon={<Users className="size-7" />}
          title={query.q ? t('emptyFiltered') : t('emptyTitle')}
          message={query.q ? '' : t('emptyMessage')}
        />
      ) : (
        <>
          <Table aria-busy={customers.isFetching}>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('columns.name')}</TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">{t('columns.phone')}</TableHeaderCell>
                <TableHeaderCell className="hidden text-right sm:table-cell">{t('columns.purchases')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.spent')}</TableHeaderCell>
                <TableHeaderCell className="hidden lg:table-cell">{t('columns.last')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {customers.data.items.map((customer) => (
                <CustomerRow key={customer.id} customer={customer} href={`/panel/${business.slug}/clientes/${customer.id}/`} />
              ))}
            </TableBody>
          </Table>
          <Pagination
            page={params.page}
            pageCount={pageCount}
            onPageChange={params.setPage}
            summary={common('pageSummary', { page: params.page, pageCount })}
            previousLabel={common('previous')}
            nextLabel={common('next')}
          />
        </>
      )}
      {creating && (
        <CustomerDialog
          customer={null}
          onClose={() => setCreating(false)}
          onSaved={(customer) => router.push(`/panel/${business.slug}/clientes/${customer.id}/`)}
        />
      )}
    </RequirePermission>
  );
}

function CustomerRow({ customer, href }: { customer: Customer; href: string }) {
  const t = useTranslations('panel.customers.list');
  const relative = useRelativeTime();
  return (
    <TableRow>
      <TableCell>
        <Link href={href} className="font-semibold hover:underline">
          {customer.name}
        </Link>
        <span className="flex flex-wrap items-center gap-x-2 text-[13px] text-secondary">
          {customer.documentNumber && <span>{t('document', { number: customer.documentNumber })}</span>}
          {customer.source === 'online_order' && <StatusPill tone="info" className="px-2 py-0 text-[11px]">{t('online')}</StatusPill>}
          <span className="md:hidden">{customer.phone ? formatPhone(customer.phone) : ''}</span>
        </span>
      </TableCell>
      <TableCell className="hidden md:table-cell">
        {customer.phone ? (
          <a
            href={whatsappLink(customer.phone)}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1.5 text-[15px] hover:underline"
            aria-label={t('whatsapp', { name: customer.name })}
          >
            <MessageCircle className="size-4 text-success-text" />
            {formatPhone(customer.phone)}
          </a>
        ) : (
          <span className="text-secondary">—</span>
        )}
      </TableCell>
      <TableCell className="hidden text-right tabular-nums sm:table-cell">{customer.totals.purchases}</TableCell>
      <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatMoney(customer.totals.spent)}</TableCell>
      <TableCell className="hidden text-[13px] text-secondary lg:table-cell">
        {customer.totals.lastPurchaseAt ? relative(customer.totals.lastPurchaseAt) : t('never')}
      </TableCell>
    </TableRow>
  );
}

function ExportButton({ query }: { query: CustomerQuery }) {
  const t = useTranslations('panel.customers.list');
  const errorText = useErrorText();
  const { business } = useActiveBusiness();
  const { repository } = useCustomersRepository();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    setBusy(true);
    try {
      const customers: Customer[] = [];
      for (let page = 1; page <= 50; page += 1) {
        const result = await repository.list({ ...query, page, limit: 100 });
        customers.push(...result.items);
        if (customers.length >= result.total) break;
      }
      const amount = (value: number) => value.toFixed(2).replace('.', ',');
      const header = [
        t('columns.name'),
        t('columns.phone'),
        t('csv.email'),
        t('csv.document'),
        t('csv.invoiceName'),
        t('csv.address'),
        t('columns.purchases'),
        t('columns.spent'),
        t('columns.last'),
      ];
      const rows = customers.map((customer) => [
        customer.name,
        customer.phone ?? '',
        customer.email ?? '',
        customer.documentNumber ?? '',
        customer.invoiceName ?? '',
        customer.address ?? '',
        String(customer.totals.purchases),
        amount(customer.totals.spent),
        customer.totals.lastPurchaseAt?.slice(0, 10) ?? '',
      ]);
      const csv = `﻿${[header, ...rows].map((row) => row.map(csvCell).join(';')).join('\r\n')}\r\n`;
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `clientes-${business.slug}-${new Date().toISOString().slice(0, 10)}.csv`;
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
    <Button size="sm" variant="secondary" loading={busy} onClick={exportCsv}>
      <Download className="size-4" />
      {t('export')}
    </Button>
  );
}
