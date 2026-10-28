'use client';

import {
  Avatar,
  Chip,
  EmptyState,
  pageCountOf,
  Pagination,
  SearchField,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { ChevronRight, CreditCard } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { ListSkeleton, LoadError } from '@/shared/list-states';
import { useListParams } from '@/shared/use-list-params';
import { type Subscription, SUBSCRIPTION_STATUSES } from '../domain/subscription';
import { SubscriptionStatusPill, useDaysFrom, usePlanPrice, useSubscriptionDate } from './subscription-format';
import { useSubscriptions } from './use-subscriptions';

const PAGE_SIZE = 20;

/** /suscripciones: one subscription per business, the paid time that ends soonest first. */
export function SubscriptionsView() {
  const t = useTranslations('subscriptions');
  const common = useTranslations('common');
  const list = useListParams(SUBSCRIPTION_STATUSES);
  const reported = list.get('informado') === '1';
  const endingSoon = list.get('prueba') === 'por-terminar';
  const query = useSubscriptions({
    q: list.q || undefined,
    status: list.status,
    reported: reported || undefined,
    endingSoon: endingSoon || undefined,
    page: list.page,
    limit: PAGE_SIZE,
  });
  const filtered = Boolean(list.q || list.status || reported || endingSoon);

  return (
    <>
      <div className="mb-5 flex flex-col gap-3">
        <SearchField
          className="lg:max-w-md"
          value={list.searchText}
          onValueChange={list.setSearchText}
          label={t('searchLabel')}
          clearLabel={common('clear')}
          placeholder={t('searchPlaceholder')}
        />
        <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('columns.status')}>
          <Chip selected={!list.status && !reported && !endingSoon} onClick={() => list.setFilters({ estado: undefined, informado: undefined, prueba: undefined })}>
            {t('filters.all')}
          </Chip>
          {SUBSCRIPTION_STATUSES.map((status) => (
            <Chip key={status} selected={list.status === status} onClick={() => list.setStatus(list.status === status ? undefined : status)}>
              {t(`filters.${status}`)}
            </Chip>
          ))}
          <Chip selected={reported} onClick={() => list.setFilters({ informado: reported ? undefined : '1' })}>
            {t('filters.reported')}
          </Chip>
          <Chip selected={endingSoon} onClick={() => list.setFilters({ prueba: endingSoon ? undefined : 'por-terminar' })}>
            {t('filters.endingSoon')}
          </Chip>
        </div>
      </div>

      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          dashed={filtered}
          icon={<CreditCard className="size-7" />}
          title={t('emptyTitle')}
          message={filtered ? t('emptyFiltered') : t('emptyMessage')}
        />
      ) : (
        <div className={query.isFetching ? 'opacity-70 transition-opacity' : undefined}>
          <p className="mb-3 text-sm text-secondary">{t('count', { count: query.data.total })}</p>
          <SubscriptionsTable subscriptions={query.data.items} />
          <SubscriptionCards subscriptions={query.data.items} />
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

/** "Prueba hasta el 24 dic 2026" or "Pagado hasta…", with how far it is. */
function Until({ subscription }: { subscription: Subscription }) {
  const t = useTranslations('subscriptions');
  const date = useSubscriptionDate();
  const daysFrom = useDaysFrom();
  const trial = subscription.status === 'trialing' || !subscription.paidThrough;
  return (
    <>
      <span className="block whitespace-nowrap">
        {t(trial ? 'trialUntil' : 'paidUntil', { date: date(trial ? subscription.trialEndsAt : subscription.periodEnd) })}
      </span>
      <span className="text-[13px] text-secondary">{daysFrom(trial ? subscription.trialEndsAt : subscription.periodEnd)}</span>
    </>
  );
}

function NextCharge({ subscription }: { subscription: Subscription }) {
  const t = useTranslations('subscriptions');
  const date = useSubscriptionDate();
  return (
    <>
      {subscription.pendingInvoice ? (
        <span className="block whitespace-nowrap">
          {t('dueOn', { amount: formatMoney(subscription.pendingInvoice.amount), date: date(subscription.pendingInvoice.dueAt) })}
        </span>
      ) : (
        <span className="block text-secondary">{t('noCharge')}</span>
      )}
      {subscription.paymentReport?.status === 'pending' && <StatusPill tone="info">{t('reported')}</StatusPill>}
    </>
  );
}

function SubscriptionsTable({ subscriptions }: { subscriptions: Subscription[] }) {
  const t = useTranslations('subscriptions');
  const date = useSubscriptionDate();
  const price = usePlanPrice();
  const router = useRouter();

  return (
    <div className="hidden md:block">
      <Table>
        <TableHead>
          <tr>
            <TableHeaderCell>{t('columns.business')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.plan')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.until')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.next')}</TableHeaderCell>
            <TableHeaderCell>{t('columns.lastPayment')}</TableHeaderCell>
          </tr>
        </TableHead>
        <TableBody>
          {subscriptions.map((subscription) => (
            <TableRow key={subscription.businessId} className="cursor-pointer" onClick={() => router.push(`/suscripciones/${subscription.businessId}`)}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar name={subscription.businessName} size="sm" />
                  <div className="flex min-w-0 flex-col">
                    <Link
                      href={`/suscripciones/${subscription.businessId}`}
                      className="truncate font-semibold hover:underline"
                      onClick={(event) => event.stopPropagation()}
                    >
                      {subscription.businessName}
                    </Link>
                    <span className="truncate text-[13px] text-secondary">{subscription.ownerName}</span>
                  </div>
                </div>
              </TableCell>
              <TableCell>
                <SubscriptionStatusPill status={subscription.status} />
              </TableCell>
              <TableCell>
                <span className="block">{subscription.plan.name}</span>
                <span className="text-[13px] whitespace-nowrap text-secondary">{price(subscription.plan)}</span>
              </TableCell>
              <TableCell>
                <Until subscription={subscription} />
              </TableCell>
              <TableCell>
                <NextCharge subscription={subscription} />
              </TableCell>
              <TableCell className="whitespace-nowrap text-secondary">
                {subscription.lastPaymentAt ? date(subscription.lastPaymentAt) : t('never')}
              </TableCell>
            </TableRow>
          ))}
        </TableBody>
      </Table>
    </div>
  );
}

/** Phones: one card per subscription. */
function SubscriptionCards({ subscriptions }: { subscriptions: Subscription[] }) {
  return (
    <ul className="flex flex-col gap-2 md:hidden">
      {subscriptions.map((subscription) => (
        <li key={subscription.businessId}>
          <Link
            href={`/suscripciones/${subscription.businessId}`}
            className="flex items-center gap-3 rounded-2xl border border-divider bg-surface p-4 transition hover:border-ink"
          >
            <span className="flex min-w-0 flex-1 flex-col gap-1">
              <span className="flex flex-wrap items-center gap-2">
                <span className="truncate font-semibold">{subscription.businessName}</span>
                <SubscriptionStatusPill status={subscription.status} />
              </span>
              <span className="text-[13px] text-secondary">
                <Until subscription={subscription} />
              </span>
              <span className="text-[13px]">
                <NextCharge subscription={subscription} />
              </span>
            </span>
            <ChevronRight className="size-5 shrink-0 text-secondary" />
          </Link>
        </li>
      ))}
    </ul>
  );
}
