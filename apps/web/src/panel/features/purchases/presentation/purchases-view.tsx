'use client';

import {
  Chip,
  cn,
  EmptyState,
  formatMoney,
  Input,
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
import { Truck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranchNames } from '@/panel/features/inventory/presentation/transfers-view';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { boliviaToday } from '@/panel/shared/dates';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useListParams } from '@/panel/shared/use-list-params';
import {
  balanceOf,
  isOverdue,
  PURCHASE_PAYMENT_STATUSES,
  PURCHASE_STATUSES,
  type PurchaseOrderSummary,
  type PurchaseQuery,
} from '../domain/purchase';
import { paymentTones, PurchasesLayout, purchaseTones } from './purchases-layout';
import { usePurchaseOrders, useSuppliers } from './use-purchases';

const PAGE_SIZE = 25;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Compras → Órdenes (N9): purchase orders of every branch with their status and balance. */
export function PurchasesView() {
  const t = useTranslations('panel.purchases.list');
  const statuses = useTranslations('panel.purchases.statuses');
  const payments = useTranslations('panel.purchases.paymentStatuses');
  const common = useTranslations('panel.common');
  const { business } = useActiveBusiness();
  const params = useListParams();
  const suppliers = useSuppliers({ includeInactive: true });
  const branches = useBranches();
  const branchName = useBranchNames();
  const status = PURCHASE_STATUSES.find((candidate) => candidate === params.get('estado'));
  const paymentStatus = PURCHASE_PAYMENT_STATUSES.find((candidate) => candidate === params.get('pago'));
  const from = params.get('desde');
  const to = params.get('hasta');
  const query: PurchaseQuery = {
    q: params.q || undefined,
    status,
    paymentStatus,
    supplierId: params.get('proveedor'),
    branchId: params.get('sucursal'),
    from: from && DATE_PATTERN.test(from) ? from : undefined,
    to: to && DATE_PATTERN.test(to) ? to : undefined,
    page: params.page,
    limit: PAGE_SIZE,
  };
  const orders = usePurchaseOrders(query);
  const filtered = Boolean(query.q || status || paymentStatus || query.supplierId || query.branchId || query.from || query.to);
  const pageCount = orders.data ? pageCountOf(orders.data.total, PAGE_SIZE) : 1;
  const today = boliviaToday();

  return (
    <RequirePermission anyOf={['purchase.view']}>
      <PurchasesLayout description={t('description')}>
        <div className="mb-3 flex flex-col gap-3 lg:flex-row lg:items-end">
          <SearchField
            value={params.searchText}
            onValueChange={params.setSearchText}
            label={t('searchLabel')}
            placeholder={t('searchPlaceholder')}
            clearLabel={common('clearSearch')}
            className="lg:flex-1"
          />
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:flex">
            <Select
              aria-label={t('supplier')}
              value={query.supplierId ?? ''}
              onChange={(event) => params.setFilters({ proveedor: event.target.value || undefined })}
              className="lg:w-48"
            >
              <option value="">{t('allSuppliers')}</option>
              {suppliers.data?.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t('branch')}
              value={query.branchId ?? ''}
              onChange={(event) => params.setFilters({ sucursal: event.target.value || undefined })}
              className="lg:w-44"
            >
              <option value="">{t('allBranches')}</option>
              {branches.data?.map((branch) => (
                <option key={branch.id} value={branch.id}>
                  {branch.name}
                </option>
              ))}
            </Select>
            <Select
              aria-label={t('payment')}
              value={paymentStatus ?? ''}
              onChange={(event) => params.setFilters({ pago: event.target.value || undefined })}
              className="lg:w-40"
            >
              <option value="">{t('allPayments')}</option>
              {PURCHASE_PAYMENT_STATUSES.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {payments(candidate)}
                </option>
              ))}
            </Select>
            <div className="col-span-2 grid grid-cols-2 gap-3 sm:col-span-1 lg:flex">
              <Input
                type="date"
                aria-label={t('from')}
                title={t('from')}
                className="h-12 lg:w-40"
                value={query.from ?? ''}
                max={query.to}
                onChange={(event) => params.setFilters({ desde: event.target.value || undefined })}
              />
              <Input
                type="date"
                aria-label={t('to')}
                title={t('to')}
                className="h-12 lg:w-40"
                value={query.to ?? ''}
                min={query.from}
                onChange={(event) => params.setFilters({ hasta: event.target.value || undefined })}
              />
            </div>
          </div>
        </div>
        <div className="scroll-row -mx-1 mb-4 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('status')}>
          {([undefined, ...PURCHASE_STATUSES] as const).map((value) => (
            <Chip
              key={value ?? 'all'}
              className="h-9 text-sm"
              selected={status === value}
              onClick={() => params.setFilters({ estado: value })}
            >
              {value ? statuses(value) : t('allStatuses')}
            </Chip>
          ))}
        </div>

        {orders.isPending ? (
          <PageSkeleton blocks={2} />
        ) : orders.isError ? (
          <LoadError error={orders.error} onRetry={() => orders.refetch()} />
        ) : orders.data.items.length === 0 ? (
          <EmptyState
            icon={<Truck className="size-7" />}
            title={filtered ? t('emptyFiltered') : t('emptyTitle')}
            message={filtered ? '' : t('emptyMessage')}
          />
        ) : (
          <>
            <Table aria-busy={orders.isFetching}>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('columns.number')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.supplier')}</TableHeaderCell>
                  <TableHeaderCell className="hidden md:table-cell">{t('columns.branch')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.total')}</TableHeaderCell>
                  <TableHeaderCell className="hidden text-right lg:table-cell">{t('columns.due')}</TableHeaderCell>
                  <TableHeaderCell className="hidden xl:table-cell">{t('columns.dates')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {orders.data.items.map((order) => (
                  <OrderRow
                    key={order.id}
                    order={order}
                    href={`/panel/${business.slug}/compras/${order.id}/`}
                    branch={branchName(order.branchId)}
                    today={today}
                  />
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
      </PurchasesLayout>
    </RequirePermission>
  );
}

function OrderRow({ order, href, branch, today }: { order: PurchaseOrderSummary; href: string; branch: string; today: string }) {
  const t = useTranslations('panel.purchases.list');
  const statuses = useTranslations('panel.purchases.statuses');
  const payments = useTranslations('panel.purchases.paymentStatuses');
  const counts = order.status !== 'draft' && order.status !== 'cancelled';
  const due = balanceOf(order);
  const overdue = counts && isOverdue(order, today);
  const date = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString('es-BO', { day: 'numeric', month: 'short' });

  return (
    <TableRow>
      <TableCell>
        <Link href={href} className="font-bold hover:underline">
          {order.number}
        </Link>
        <span className="block text-[13px] text-secondary">
          {order.status === 'partially_received' || order.status === 'received'
            ? t('unitsReceived', { received: order.unitsReceived, units: order.units })
            : t('units', { count: order.units })}
        </span>
      </TableCell>
      <TableCell>
        <span className="font-semibold">{order.supplierName}</span>
        <span className="block text-[13px] text-secondary md:hidden">{branch}</span>
      </TableCell>
      <TableCell className="hidden md:table-cell">{branch}</TableCell>
      <TableCell>
        <span className="flex flex-col items-start gap-1">
          <StatusPill tone={purchaseTones[order.status]} dot className="whitespace-nowrap">
            {statuses(order.status)}
          </StatusPill>
          {counts && (
            <StatusPill tone={paymentTones[order.paymentStatus]} className="px-2 py-0 text-xs whitespace-nowrap">
              {payments(order.paymentStatus)}
            </StatusPill>
          )}
        </span>
      </TableCell>
      <TableCell className={cn('text-right font-semibold whitespace-nowrap tabular-nums', order.status === 'cancelled' && 'text-secondary line-through')}>
        {formatMoney(order.total)}
      </TableCell>
      <TableCell className={cn('hidden text-right whitespace-nowrap tabular-nums lg:table-cell', overdue && 'font-bold text-error-text')}>
        {counts && due > 0 ? formatMoney(due) : '—'}
      </TableCell>
      <TableCell className="hidden text-[13px] whitespace-nowrap text-secondary xl:table-cell">
        {order.expectedDate && (order.status === 'confirmed' || order.status === 'partially_received') && (
          <span className="block">{t('arrives', { date: date(order.expectedDate) })}</span>
        )}
        {counts && due > 0 && order.dueDate && (
          <span className={cn('block', overdue && 'font-semibold text-error-text')}>
            {t(overdue ? 'overdueSince' : 'dueOn', { date: date(order.dueDate) })}
          </span>
        )}
      </TableCell>
    </TableRow>
  );
}
