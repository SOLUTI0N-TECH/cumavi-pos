'use client';

import { isApiError } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  cn,
  ConfirmDialog,
  EmptyState,
  formatMoney,
  StatCard,
  StatusPill,
} from '@cumavi-pos/ui';
import { ArrowLeft, MessageCircle, Pencil, Trash2, UserX } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { orderTones } from '@/panel/features/orders/presentation/order-detail-view';
import { saleTones } from '@/panel/features/sales/presentation/sales-view';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import { type Customer, whatsappLink } from '../domain/customer';
import { CustomerDialog } from './customer-dialog';
import { useCustomer, useCustomerMutations, useCustomerOrders, useCustomerSales } from './use-customers';

/** Detail of a customer: data, totals, purchases in every branch, WhatsApp. */
export function CustomerDetailView({ customerId }: { customerId: string }) {
  const t = useTranslations('panel.customers.detail');
  const { business } = useActiveBusiness();
  const customer = useCustomer(customerId);

  return (
    <RequirePermission anyOf={['customer.view']}>
      {customer.isPending ? (
        <PageSkeleton />
      ) : customer.isError && isApiError(customer.error) && customer.error.code === 'customerNotFound' ? (
        <EmptyState
          icon={<UserX className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/clientes/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : customer.isError ? (
        <LoadError error={customer.error} onRetry={() => customer.refetch()} />
      ) : (
        <CustomerDetail customer={customer.data} />
      )}
    </RequirePermission>
  );
}

function CustomerDetail({ customer }: { customer: Customer }) {
  const t = useTranslations('panel.customers.detail');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const router = useRouter();
  const dateTime = useDateTime();
  const { business, can } = useActiveBusiness();
  const { remove } = useCustomerMutations();
  const [editing, setEditing] = useState(false);
  const [deleting, setDeleting] = useState(false);
  const firstName = customer.name.split(' ')[0] ?? customer.name;
  const average = customer.totals.purchases ? customer.totals.spent / customer.totals.purchases : 0;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link
            href={`/panel/${business.slug}/clientes/`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
          >
            <ArrowLeft className="size-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{customer.name}</h1>
            <StatusPill tone={customer.source === 'online_order' ? 'info' : 'neutral'}>{t(`sources.${customer.source}`)}</StatusPill>
          </div>
          <p className="text-[15px] text-secondary">{t('since', { date: dateTime(customer.createdAt, { withTime: false }) })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {customer.phone && (
            <a
              href={whatsappLink(customer.phone, t('whatsappGreeting', { name: firstName, business: business.name }))}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('secondary', 'sm')}
            >
              <MessageCircle className="size-4" />
              {t('whatsapp')}
            </a>
          )}
          {can('customer.manage') && (
            <>
              <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
                <Pencil className="size-4" />
                {t('edit')}
              </Button>
              <Button size="sm" variant="ghost" onClick={() => setDeleting(true)}>
                <Trash2 className="size-4" />
                {t('delete')}
              </Button>
            </>
          )}
        </div>
      </div>

      <div className="grid gap-4 sm:grid-cols-3">
        <StatCard label={t('spent')} value={formatMoney(customer.totals.spent)} />
        <StatCard label={t('purchases')} value={String(customer.totals.purchases)} detail={customer.totals.purchases ? t('average', { amount: formatMoney(average) }) : undefined} />
        <StatCard
          label={t('last')}
          value={customer.totals.lastPurchaseAt ? dateTime(customer.totals.lastPurchaseAt, { withTime: false }) : t('never')}
        />
      </div>

      <div className="grid gap-5 lg:grid-cols-[340px_minmax(0,1fr)]">
        <Card>
          <CardHeader title={t('dataTitle')} />
          <dl className="flex flex-col gap-3 text-[15px]">
            <Info label={t('phone')} value={customer.phone ? formatPhone(customer.phone) : null} />
            <Info label={t('email')} value={customer.email} />
            <Info label={t('document')} value={customer.documentNumber} />
            <Info label={t('invoiceName')} value={customer.invoiceName} />
            <Info label={t('address')} value={customer.address} />
            <Info label={t('note')} value={customer.note} />
          </dl>
        </Card>
        <div className="flex min-w-0 flex-col gap-5">
          <PurchasesCard customer={customer} />
          {can('order.view') && <OrdersCard customer={customer} />}
        </div>
      </div>

      {editing && <CustomerDialog customer={customer} onClose={() => setEditing(false)} />}
      <ConfirmDialog
        open={deleting}
        onOpenChange={setDeleting}
        title={t('deleteTitle', { name: customer.name })}
        message={t('deleteMessage')}
        confirmLabel={t('delete')}
        cancelLabel={common('cancel')}
        closeLabel={common('close')}
        tone="danger"
        errorText={errorText}
        onConfirm={async () => {
          await remove.mutateAsync(customer.id);
          toast.success(t('deleted', { name: customer.name }));
          router.push(`/panel/${business.slug}/clientes/`);
        }}
      />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string | null }) {
  return (
    <div className="flex flex-col gap-0.5">
      <dt className="text-[13px] font-semibold text-secondary">{label}</dt>
      <dd className={cn('break-words', !value && 'text-placeholder')}>{value ?? '—'}</dd>
    </div>
  );
}

/** Purchases in every branch; those of the active branch open their detail. */
function PurchasesCard({ customer }: { customer: Customer }) {
  const t = useTranslations('panel.customers.detail');
  const statuses = useTranslations('panel.sales.list.statuses');
  const { business, branch, can } = useActiveBusiness();
  const dateTime = useDateTime();
  const branches = useBranches();
  const allowed = can('sale.view_all');
  const sales = useCustomerSales(customer.id, allowed);
  const items = sales.data?.pages.flatMap((page) => page.items) ?? [];
  const branchName = (id: string) => branches.data?.find((candidate) => candidate.id === id)?.name ?? '';

  return (
    <Card>
      <CardHeader title={t('purchasesTitle')} description={allowed ? t('purchasesHint') : undefined} />
      {!allowed ? (
        <p className="text-sm text-secondary">{t('purchasesNoPermission')}</p>
      ) : sales.isPending ? (
        <PageSkeleton blocks={1} />
      ) : sales.isError ? (
        <LoadError error={sales.error} onRetry={() => sales.refetch()} />
      ) : items.length === 0 ? (
        <p className="text-sm text-secondary">{t('noPurchases')}</p>
      ) : (
        <>
          <ul className="flex flex-col divide-y divide-divider-soft">
            {items.map((sale) => {
              const content = (
                <>
                  <span className="flex min-w-0 flex-col">
                    <span className="font-semibold">
                      {sale.number}
                      <span className="font-normal text-secondary"> · {branchName(sale.branchId)}</span>
                      {sale.status !== 'completed' && (
                        <StatusPill tone={saleTones[sale.status]} className="ml-2 py-0.5 text-[11px]">
                          {statuses(sale.status)}
                        </StatusPill>
                      )}
                    </span>
                    <span className="text-[13px] text-secondary">
                      {dateTime(sale.soldAt)} · {t('units', { count: sale.units })}
                    </span>
                  </span>
                  <span className={cn('font-semibold whitespace-nowrap tabular-nums', sale.status === 'cancelled' && 'text-secondary line-through')}>
                    {formatMoney(sale.total)}
                  </span>
                </>
              );
              return (
                <li key={sale.id}>
                  {/* Sales are read in their own branch: only the active branch's open here. */}
                  {sale.branchId === branch?.id ? (
                    <Link href={`/panel/${business.slug}/ventas/${sale.id}/`} className="flex items-center justify-between gap-3 py-2.5 hover:underline">
                      {content}
                    </Link>
                  ) : (
                    <div className="flex items-center justify-between gap-3 py-2.5">{content}</div>
                  )}
                </li>
              );
            })}
          </ul>
          {sales.hasNextPage && (
            <Button className="mt-3" size="sm" variant="secondary" loading={sales.isFetchingNextPage} onClick={() => sales.fetchNextPage()}>
              {t('more')}
            </Button>
          )}
        </>
      )}
    </Card>
  );
}

/** Online orders of the customer; those of the active branch open their detail. */
function OrdersCard({ customer }: { customer: Customer }) {
  const t = useTranslations('panel.customers.detail');
  const statuses = useTranslations('panel.orders.statuses');
  const { business, branch } = useActiveBusiness();
  const dateTime = useDateTime();
  const orders = useCustomerOrders(customer.id, true);

  return (
    <Card>
      <CardHeader title={t('ordersTitle')} />
      {orders.isPending ? (
        <PageSkeleton blocks={1} />
      ) : orders.isError ? (
        <LoadError error={orders.error} onRetry={() => orders.refetch()} />
      ) : orders.data.length === 0 ? (
        <p className="text-sm text-secondary">{t('noOrders')}</p>
      ) : (
        <ul className="flex flex-col divide-y divide-divider-soft">
          {orders.data.map((order) => {
            const content = (
              <>
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">
                    #{order.number}
                    <StatusPill tone={orderTones[order.status]} className="ml-2 py-0.5 text-[11px]">
                      {statuses(order.status)}
                    </StatusPill>
                  </span>
                  <span className="truncate text-[13px] text-secondary">
                    {dateTime(order.createdAt)} · {order.firstLines.join(', ')}
                  </span>
                </span>
                <span className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(order.total)}</span>
              </>
            );
            return (
              <li key={order.id}>
                {order.branchId === branch?.id ? (
                  <Link href={`/panel/${business.slug}/pedidos/${order.id}/`} className="flex items-center justify-between gap-3 py-2.5 hover:underline">
                    {content}
                  </Link>
                ) : (
                  <div className="flex items-center justify-between gap-3 py-2.5">{content}</div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
}
