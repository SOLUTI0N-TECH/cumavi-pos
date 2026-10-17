'use client';

import { cn, EmptyState, formatMoney, Select, StatCard, StatusPill } from '@cumavi-pos/ui';
import { MessageCircle, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { whatsappLink } from '@/panel/features/customers/domain/customer';
import { useBranchNames } from '@/panel/features/inventory/presentation/transfers-view';
import { boliviaToday } from '@/panel/shared/dates';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useListParams } from '@/panel/shared/use-list-params';
import { daysUntil, type Payable } from '../domain/purchase';
import { supplierWhatsApp } from '../domain/supplier';
import { PurchasesLayout } from './purchases-layout';
import { usePayables } from './use-purchases';

/** Compras → Por pagar (N9): balances by supplier and due date, overdue first. */
export function PayablesView() {
  const t = useTranslations('panel.purchases.payables');
  const params = useListParams();
  const payables = usePayables();
  const today = boliviaToday();
  const supplierId = params.get('proveedor');
  const all = payables.data ?? [];
  const visible = all.filter((payable) => !supplierId || payable.supplierId === supplierId);
  const sum = (values: number[]) => values.reduce((total, value) => total + Math.round(value * 100), 0) / 100;
  const inWeek = sum(
    visible.flatMap((payable) =>
      payable.orders
        .filter((order) => order.dueDate && daysUntil(order.dueDate, today) >= 0 && daysUntil(order.dueDate, today) <= 7)
        .map((order) => order.due),
    ),
  );

  return (
    <RequirePermission anyOf={['purchase.view']}>
      <PurchasesLayout description={t('description')}>
        {payables.isPending ? (
          <PageSkeleton blocks={2} />
        ) : payables.isError ? (
          <LoadError error={payables.error} onRetry={() => payables.refetch()} />
        ) : all.length === 0 ? (
          <EmptyState icon={<Wallet className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
        ) : (
          <div className="flex flex-col gap-5">
            <div className="grid gap-4 sm:grid-cols-3">
              <StatCard label={t('total')} value={formatMoney(sum(visible.map((payable) => payable.due)))} />
              <StatCard
                label={t('overdue')}
                value={<span className={cn(sum(visible.map((payable) => payable.overdue)) > 0 && 'text-error-text')}>{formatMoney(sum(visible.map((payable) => payable.overdue)))}</span>}
              />
              <StatCard label={t('thisWeek')} value={formatMoney(inWeek)} />
            </div>
            {all.length > 1 && (
              <Select
                aria-label={t('supplier')}
                value={supplierId ?? ''}
                onChange={(event) => params.setFilters({ proveedor: event.target.value || undefined })}
                className="sm:w-72"
              >
                <option value="">{t('allSuppliers')}</option>
                {all.map((payable) => (
                  <option key={payable.supplierId} value={payable.supplierId}>
                    {payable.supplierName}
                  </option>
                ))}
              </Select>
            )}
            <ul className="flex flex-col gap-4">
              {visible.map((payable) => (
                <PayableCard key={payable.supplierId} payable={payable} today={today} />
              ))}
            </ul>
          </div>
        )}
      </PurchasesLayout>
    </RequirePermission>
  );
}

function PayableCard({ payable, today }: { payable: Payable; today: string }) {
  const t = useTranslations('panel.purchases.payables');
  const { business } = useActiveBusiness();
  const branchName = useBranchNames();
  const whatsapp = supplierWhatsApp({ phone: payable.supplierPhone });
  const date = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString('es-BO', { day: 'numeric', month: 'short', year: 'numeric' });

  return (
    <li className="overflow-hidden rounded-2xl border border-divider bg-surface">
      <div className="flex flex-wrap items-center justify-between gap-3 border-b border-divider-soft px-4 py-3 sm:px-5">
        <span className="flex min-w-0 flex-col">
          <span className="text-lg font-bold">{payable.supplierName}</span>
          <span className="text-[13px] text-secondary">{t('orders', { count: payable.orders.length })}</span>
        </span>
        <span className="flex items-center gap-3">
          {whatsapp && (
            <a
              href={whatsappLink(whatsapp)}
              target="_blank"
              rel="noopener noreferrer"
              aria-label={t('whatsapp', { name: payable.supplierName })}
              title={t('whatsapp', { name: payable.supplierName })}
              className="flex size-9 items-center justify-center rounded-full border border-border-soft text-success-text hover:border-ink"
            >
              <MessageCircle className="size-4" />
            </a>
          )}
          <span className="text-right">
            <span className="block text-lg font-bold tabular-nums">{formatMoney(payable.due)}</span>
            {payable.overdue > 0 && (
              <span className="block text-[13px] font-semibold text-error-text">
                {t('overdueAmount', { amount: formatMoney(payable.overdue) })}
              </span>
            )}
          </span>
        </span>
      </div>
      <ul className="divide-y divide-divider-soft">
        {payable.orders.map((order) => {
          const days = order.dueDate ? daysUntil(order.dueDate, today) : null;
          return (
            <li key={order.id}>
              <Link
                href={`/panel/${business.slug}/compras/${order.id}/`}
                className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 hover:bg-surface-muted sm:px-5"
              >
                <span className="flex min-w-0 flex-col">
                  <span className="font-semibold">
                    {order.number} <span className="font-normal text-secondary">· {branchName(order.branchId)}</span>
                  </span>
                  <span className="text-[13px] text-secondary">
                    {t('paidOf', { paid: formatMoney(order.paid), total: formatMoney(order.total) })}
                  </span>
                </span>
                <span className="flex items-center gap-3">
                  {days === null ? (
                    <StatusPill tone="neutral">{t('noDueDate')}</StatusPill>
                  ) : (
                    <StatusPill tone={days < 0 ? 'error' : days <= 7 ? 'warning' : 'neutral'} className="whitespace-nowrap">
                      {days < 0
                        ? t('overdueDays', { count: -days })
                        : days === 0
                          ? t('dueToday')
                          : t('dueIn', { count: days, date: date(order.dueDate!) })}
                    </StatusPill>
                  )}
                  <span className="w-28 text-right font-bold tabular-nums">{formatMoney(order.due)}</span>
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </li>
  );
}
