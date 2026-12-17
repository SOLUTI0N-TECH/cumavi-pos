'use client';

import { BUSINESS_STATUSES, BUSINESS_TYPES, DEPARTMENTS } from '@cumavi-pos/api-client';
import {
  Avatar,
  Button,
  buttonClasses,
  Chip,
  EmptyState,
  PageHeader,
  pageCountOf,
  Pagination,
  SearchField,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { Building2, ChevronRight, Download, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { csvMoney, downloadCsv, toCsv } from '@/shared/csv';
import { ListSkeleton, LoadError } from '@/shared/list-states';
import { useCanAdmin } from '@/shared/require-permission';
import { useErrorText } from '@/shared/use-error-text';
import { useListParams } from '@/shared/use-list-params';
import { useRelativeTime } from '@/shared/use-relative-time';
import {
  type AdminBusiness,
  BUSINESS_ACTIVITIES,
  BUSINESS_SORTS,
  type BusinessQuery,
} from '../domain/admin-business';
import { businessesFeatures } from '../data';
import { BusinessStatusPill } from './business-status-pill';
import { useBusinesses, useBusinessesRepository } from './use-businesses';

const PAGE_SIZE = 20;

/** /negocios: every business, searchable, filtered by status, paginated by the server. */
export function BusinessesView() {
  const t = useTranslations('businesses');
  const common = useTranslations('common');
  const catalogs = useTranslations('catalogs');
  const can = useCanAdmin();
  const list = useListParams(BUSINESS_STATUSES);
  const filters: Omit<BusinessQuery, 'page' | 'limit'> = {
    q: list.q || undefined,
    status: list.status,
    type: BUSINESS_TYPES.find((value) => value === list.get('tipo')),
    department: DEPARTMENTS.find((value) => value === list.get('departamento')),
    activity: BUSINESS_ACTIVITIES.find((value) => value === list.get('actividad')),
    sort: BUSINESS_SORTS.find((value) => value === list.get('orden')),
  };
  const query = useBusinesses({ ...filters, page: list.page, limit: PAGE_SIZE });
  const data = query.data;
  const filtered = Boolean(list.q || list.status || filters.type || filters.department || filters.activity);

  return (
    <>
      <PageHeader
        title={t('title')}
        description={data ? t('count', { count: data.total }) : t('description')}
        actions={
          <>
            <ExportButton filters={filters} />
            {can('platform.businesses.create') && (
              <Link href="/negocios/nuevo" className={buttonClasses('primary', 'sm')}>
                <Plus className="size-4" />
                {t('register')}
              </Link>
            )}
          </>
        }
      />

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
          {BUSINESS_STATUSES.map((status) => (
            <Chip key={status} selected={list.status === status} onClick={() => list.setStatus(status)}>
              {t(`filters.${status}`)}
            </Chip>
          ))}
        </div>
      </div>
      {businessesFeatures().filters && (
        <div className="mb-5 grid grid-cols-2 gap-3 md:grid-cols-4">
          <Select aria-label={t('columns.type')} value={filters.type ?? ''} onChange={(event) => list.setFilters({ tipo: event.target.value || undefined })}>
            <option value="">{t('filters.allTypes')}</option>
            {BUSINESS_TYPES.map((value) => (
              <option key={value} value={value}>
                {catalogs(`businessTypes.${value}`)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('columns.location')}
            value={filters.department ?? ''}
            onChange={(event) => list.setFilters({ departamento: event.target.value || undefined })}
          >
            <option value="">{t('filters.allDepartments')}</option>
            {DEPARTMENTS.map((value) => (
              <option key={value} value={value}>
                {catalogs(`departments.${value}`)}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('filters.activity')}
            value={filters.activity ?? ''}
            onChange={(event) => list.setFilters({ actividad: event.target.value || undefined })}
          >
            <option value="">{t('filters.anyActivity')}</option>
            {BUSINESS_ACTIVITIES.map((value) => (
              <option key={value} value={value}>
                {t(`filters.activities.${value}`)}
              </option>
            ))}
          </Select>
          <Select aria-label={t('filters.sort')} value={filters.sort ?? 'recent'} onChange={(event) => list.setFilters({ orden: event.target.value === 'recent' ? undefined : event.target.value })}>
            {BUSINESS_SORTS.map((value) => (
              <option key={value} value={value}>
                {t(`filters.sorts.${value}`)}
              </option>
            ))}
          </Select>
        </div>
      )}

      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          dashed={filtered}
          icon={<Building2 className="size-7" />}
          title={t('emptyTitle')}
          message={filtered ? t('emptyFiltered') : t('emptyMessage')}
        />
      ) : (
        <div className={query.isFetching ? 'opacity-70 transition-opacity' : undefined}>
          <BusinessesTable businesses={query.data.items} />
          <BusinessCards businesses={query.data.items} />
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

/** CSV of every business that matches the filters (`;`, BOM, decimal comma). */
function ExportButton({ filters }: { filters: Omit<BusinessQuery, 'page' | 'limit'> }) {
  const t = useTranslations('businesses');
  const catalogs = useTranslations('catalogs');
  const errorText = useErrorText();
  const repository = useBusinessesRepository();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    const { metrics } = businessesFeatures();
    setBusy(true);
    try {
      const businesses: AdminBusiness[] = [];
      for (let page = 1; page <= 100; page += 1) {
        const result = await repository.list({ ...filters, page, limit: 100 });
        businesses.push(...result.items);
        if (businesses.length >= result.total) break;
      }
      const header = [
        t('columns.business'),
        t('csv.slug'),
        t('columns.type'),
        t('csv.city'),
        t('csv.department'),
        t('columns.owner'),
        t('csv.phone'),
        t('columns.status'),
        t('csv.registered'),
        ...(metrics ? [t('csv.sales30d'), t('csv.amount30d'), t('csv.orders30d'), t('csv.lastActivity')] : []),
      ];
      const rows = businesses.map((business) => [
        business.name,
        business.slug,
        catalogs(`businessTypes.${business.type}`),
        business.city,
        catalogs(`departments.${business.department}`),
        business.owner.displayName,
        business.owner.phone ?? '',
        catalogs(`businessStatus.${business.status}`),
        business.createdAt.slice(0, 10),
        ...(metrics
          ? [
              String(business.metrics.sales30d.count),
              csvMoney(business.metrics.sales30d.amount),
              String(business.metrics.orders30d.count),
              business.metrics.lastActivityAt?.slice(0, 10) ?? '',
            ]
          : []),
      ]);
      downloadCsv('negocios', toCsv([header, ...rows]));
      toast.success(t('exported', { count: businesses.length }));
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

function BusinessesTable({ businesses }: { businesses: AdminBusiness[] }) {
  const t = useTranslations('businesses');
  const catalogs = useTranslations('catalogs');
  const common = useTranslations('common');
  const relativeTime = useRelativeTime();
  const router = useRouter();
  const { metrics } = businessesFeatures();

  return (
    <div className="hidden md:block">
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell>{t('columns.business')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.location')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.owner')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
            {metrics && <TableHeaderCell className="text-right">{t('columns.sales')}</TableHeaderCell>}
            {metrics && <TableHeaderCell>{t('columns.lastActivity')}</TableHeaderCell>}
          </tr>
        </TableHead>
        <TableBody>
          {businesses.map((business) => (
            <TableRow
              key={business.id}
              className="cursor-pointer"
              onClick={() => router.push(`/negocios/${business.id}`)}
            >
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar name={business.name} size="sm" />
                  <div className="flex min-w-0 flex-col">
                    <Link
                      href={`/negocios/${business.id}`}
                      className="truncate font-semibold hover:underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {business.name}
                    </Link>
                    <span className="truncate text-[13px] text-secondary">
                      {catalogs(`businessTypes.${business.type}`)}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="text-secondary">
                {[business.city, catalogs(`departments.${business.department}`)].filter(Boolean).join(', ')}
              </TableCell>
              <TableCell>
                {business.owner.displayName}
                {business.ownerInvitation && <span className="block text-[13px] text-warning-text">{t('ownerPending')}</span>}
              </TableCell>
              <TableCell>
                <BusinessStatusPill status={business.status} />
              </TableCell>
              {metrics && (
                <TableCell className="text-right tabular-nums">
                  <div className="font-semibold whitespace-nowrap">{formatMoney(business.metrics.sales30d.amount)}</div>
                  <div className="text-[13px] text-secondary">
                    {t('salesCount', { count: business.metrics.sales30d.count })}
                  </div>
                </TableCell>
              )}
              {metrics && (
                <TableCell className="whitespace-nowrap text-secondary">
                  {business.metrics.lastActivityAt
                    ? relativeTime(business.metrics.lastActivityAt)
                    : common('never')}
                </TableCell>
              )}
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Phones: one card per business instead of a wide table. */
function BusinessCards({ businesses }: { businesses: AdminBusiness[] }) {
  const t = useTranslations('businesses');
  const catalogs = useTranslations('catalogs');

  return (
    <ul className="flex flex-col gap-2 md:hidden">
      {businesses.map((business) => (
        <li key={business.id}>
          <Link
            href={`/negocios/${business.id}`}
            className="flex items-center gap-3 rounded-2xl border border-divider bg-surface p-4 transition hover:border-ink"
          >
            <Avatar name={business.name} size="sm" />
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="truncate font-semibold">{business.name}</span>
              <span className="truncate text-[13px] text-secondary">
                {[catalogs(`businessTypes.${business.type}`), business.city].filter(Boolean).join(' · ')}
              </span>
              <span className="flex items-center gap-2 text-[13px] text-secondary">
                <BusinessStatusPill status={business.status} />
                {businessesFeatures().metrics && t('salesCount', { count: business.metrics.sales30d.count })}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-secondary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
