'use client';

import {
  Button,
  Chip,
  EmptyState,
  formatMoney,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { History } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useListParams } from '@/panel/shared/use-list-params';
import type { OrderStatus } from '../domain/order';
import { orderTones } from './order-detail-view';
import { OrdersLayout } from './orders-board-view';
import { useOrderHistory } from './use-orders';

const FILTERS: readonly (OrderStatus | 'all')[] = ['all', 'delivered', 'cancelled', 'new', 'confirmed', 'ready'];

/** Pedidos → Historial (N7): every order of the branch, newest first. */
export function OrdersHistoryView() {
  const t = useTranslations('panel.orders');
  const { business } = useActiveBusiness();
  const dateTime = useDateTime();
  const params = useListParams();
  const status = FILTERS.find((candidate) => candidate === params.get('estado')) ?? 'all';
  const orders = useOrderHistory({ status: status === 'all' ? undefined : status, limit: 30 });
  const items = orders.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <RequirePermission anyOf={['order.view']}>
      <OrdersLayout>
        <div className="scroll-row -mx-1 mb-4 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('history.status')}>
          {FILTERS.map((value) => (
            <Chip
              key={value}
              className="h-9 text-sm"
              selected={status === value}
              onClick={() => params.setFilters({ estado: value === 'all' ? undefined : value })}
            >
              {value === 'all' ? t('history.all') : t(`statuses.${value}`)}
            </Chip>
          ))}
        </div>
        {orders.isPending ? (
          <PageSkeleton blocks={2} />
        ) : orders.isError ? (
          <LoadError error={orders.error} onRetry={() => orders.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState icon={<History className="size-7" />} title={t('history.emptyTitle')} message={t('history.emptyMessage')} />
        ) : (
          <>
            <Table aria-busy={orders.isFetching}>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('history.columns.number')}</TableHeaderCell>
                  <TableHeaderCell>{t('history.columns.date')}</TableHeaderCell>
                  <TableHeaderCell>{t('history.columns.customer')}</TableHeaderCell>
                  <TableHeaderCell className="hidden md:table-cell">{t('history.columns.fulfillment')}</TableHeaderCell>
                  <TableHeaderCell>{t('history.columns.status')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('history.columns.total')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((order) => (
                  <TableRow key={order.id}>
                    <TableCell>
                      <Link href={`/panel/${business.slug}/pedidos/${order.id}/`} className="font-bold hover:underline">
                        #{order.number}
                      </Link>
                    </TableCell>
                    <TableCell className="text-[13px] whitespace-nowrap">{dateTime(order.createdAt)}</TableCell>
                    <TableCell>
                      {order.customer.name}
                      <span className="block truncate text-[13px] text-secondary">{order.firstLines.join(', ')}</span>
                    </TableCell>
                    <TableCell className="hidden text-[13px] md:table-cell">{t(`fulfillment.${order.fulfillment}`)}</TableCell>
                    <TableCell>
                      <StatusPill tone={orderTones[order.status]} className="whitespace-nowrap">
                        {t(`statuses.${order.status}`)}
                      </StatusPill>
                      {order.saleNumber && <span className="block text-[12px] text-secondary">{t('history.sale', { number: order.saleNumber })}</span>}
                    </TableCell>
                    <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatMoney(order.total)}</TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {orders.hasNextPage && (
              <div className="flex justify-center pt-4">
                <Button variant="secondary" loading={orders.isFetchingNextPage} onClick={() => orders.fetchNextPage()}>
                  {t('history.more')}
                </Button>
              </div>
            )}
          </>
        )}
      </OrdersLayout>
    </RequirePermission>
  );
}
