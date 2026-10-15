'use client';

import { BUSINESS_STATUSES } from '@cumavi-pos/api-client';
import {
  Avatar,
  Chip,
  EmptyState,
  PageHeader,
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
import { Building2, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { ListSkeleton, LoadError } from '@/shared/list-states';
import { useListParams } from '@/shared/use-list-params';
import { useRelativeTime } from '@/shared/use-relative-time';
import type { AdminBusiness } from '../domain/admin-business';
import { BusinessStatusPill } from './business-status-pill';
import { useBusinesses } from './use-businesses';

const PAGE_SIZE = 20;

/** /negocios: every business, searchable, filtered by status, paginated by the server. */
export function BusinessesView() {
  const t = useTranslations('businesses');
  const common = useTranslations('common');
  const list = useListParams(BUSINESS_STATUSES);
  const query = useBusinesses({ q: list.q || undefined, status: list.status, page: list.page, limit: PAGE_SIZE });
  const data = query.data;
  const filtered = Boolean(list.q || list.status);

  return (
    <>
      <PageHeader title={t('title')} description={data ? t('count', { count: data.total }) : t('description')} />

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

function BusinessesTable({ businesses }: { businesses: AdminBusiness[] }) {
  const t = useTranslations('businesses');
  const catalogs = useTranslations('catalogs');
  const common = useTranslations('common');
  const relativeTime = useRelativeTime();
  const router = useRouter();

  return (
    <div className="hidden md:block">
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell>{t('columns.business')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.location')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.owner')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
            <TableHeaderCell className="text-right">{t('columns.sales')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.lastActivity')}</TableHeaderCell>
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
                {business.city}, {catalogs(`departments.${business.department}`)}
              </TableCell>
              <TableCell>{business.owner.displayName}</TableCell>
              <TableCell>
                <BusinessStatusPill status={business.status} />
              </TableCell>
              <TableCell className="text-right tabular-nums">
                <div className="font-semibold">{formatMoney(business.metrics.sales30d.amount)}</div>
                <div className="text-[13px] text-secondary">
                  {t('salesCount', { count: business.metrics.sales30d.count })}
                </div>
              </TableCell>
              <TableCell className="whitespace-nowrap text-secondary">
                {business.metrics.lastActivityAt
                  ? relativeTime(business.metrics.lastActivityAt)
                  : common('never')}
              </TableCell>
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
                {catalogs(`businessTypes.${business.type}`)} · {business.city}
              </span>
              <span className="flex items-center gap-2 text-[13px] text-secondary">
                <BusinessStatusPill status={business.status} />
                {t('salesCount', { count: business.metrics.sales30d.count })}
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-secondary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
