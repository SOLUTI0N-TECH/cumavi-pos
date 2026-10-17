'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  cn,
  Dialog,
  EmptyState,
  Field,
  formatMoney,
  StatusPill,
  Textarea,
} from '@cumavi-pos/ui';
import { ArrowLeft, Ban, FileText, Receipt, Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { MethodBadge } from '@/panel/features/payment-methods/presentation/payment-methods-view';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import { cancelBlocker, changeOf, netOf, type Sale } from '../domain/sale';
import { saleTones } from './sales-view';
import { useCancelSale, useSale } from './use-sales';

/** Detail of a sale: lines, payments, returns, its cash session; receipt and void. */
export function SaleDetailView({ saleId }: { saleId: string }) {
  const t = useTranslations('panel.sales.detail');
  const { business } = useActiveBusiness();
  const sale = useSale(saleId);

  return (
    <RequirePermission anyOf={['sale.view_own', 'sale.view_all']}>
      {sale.isPending ? (
        <PageSkeleton />
      ) : sale.isError && isApiError(sale.error) && sale.error.code === 'saleNotFound' ? (
        <EmptyState
          icon={<Receipt className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/ventas/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : sale.isError ? (
        <LoadError error={sale.error} onRetry={() => sale.refetch()} />
      ) : (
        <SaleDetail sale={sale.data} />
      )}
    </RequirePermission>
  );
}

function SaleDetail({ sale }: { sale: Sale }) {
  const t = useTranslations('panel.sales.detail');
  const list = useTranslations('panel.sales.list');
  const errors = useTranslations('errors');
  const { business, can, canIn } = useActiveBusiness();
  const dateTime = useDateTime();
  const [cancelling, setCancelling] = useState(false);
  const blocker = cancelBlocker(sale);
  const base = `/panel/${business.slug}/`;

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link href={`${base}ventas/`} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
            <ArrowLeft className="size-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{t('title', { number: sale.number })}</h1>
            <StatusPill tone={saleTones[sale.status]} dot>
              {list(`statuses.${sale.status}`)}
            </StatusPill>
          </div>
          <p className="text-[15px] text-secondary">
            {t('soldBy', { date: dateTime(sale.soldAt), name: sale.cashierName, register: sale.cashRegisterName })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}ventas/${sale.id}/comprobante/`} className={buttonClasses('secondary', 'sm')}>
            <FileText className="size-4" />
            {t('receipt')}
          </Link>
          {can('sale.cancel') && sale.status !== 'cancelled' && (
            <Button
              size="sm"
              variant="secondary"
              disabled={Boolean(blocker)}
              title={blocker ? errors(blocker) : undefined}
              onClick={() => setCancelling(true)}
            >
              <Ban className="size-4" />
              {t('cancel')}
            </Button>
          )}
        </div>
      </div>

      {sale.status === 'cancelled' && (
        <p role="status" className="rounded-xl bg-error-surface px-4 py-3 text-[15px] text-error-text">
          {t('cancelledBanner', {
            name: sale.cancelledBy ?? '—',
            date: sale.cancelledAt ? dateTime(sale.cancelledAt) : '—',
            reason: sale.cancelReason ?? '—',
          })}
        </p>
      )}
      {can('sale.cancel') && blocker === 'saleCancelWindowClosed' && sale.status !== 'cancelled' && (
        <p className="text-sm text-secondary">{t('cancelClosedHint')}</p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
        <Card>
          <CardHeader title={t('linesTitle', { count: sale.lines.reduce((sum, line) => sum + line.quantity, 0) })} />
          <div className="overflow-x-auto">
            <table className="w-full min-w-[480px] border-collapse text-left text-sm">
              <thead className="border-b border-divider text-xs font-semibold tracking-wide text-secondary uppercase">
                <tr>
                  <th className="py-2 pr-3">{t('columns.product')}</th>
                  <th className="px-3 py-2 text-right">{t('columns.quantity')}</th>
                  <th className="px-3 py-2 text-right">{t('columns.price')}</th>
                  {sale.discount > 0 && <th className="px-3 py-2 text-right">{t('columns.discount')}</th>}
                  <th className="py-2 pl-3 text-right">{t('columns.total')}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-divider-soft">
                {sale.lines.map((line) => (
                  <tr key={line.id}>
                    <td className="py-2.5 pr-3">
                      <Link href={`${base}productos/${line.productId}/`} className="font-semibold hover:underline">
                        {line.productName}
                      </Link>
                      <span className="block text-[13px] text-secondary">
                        {[line.variantLabel, line.sku].filter(Boolean).join(' · ')}
                      </span>
                      {line.returnedQuantity > 0 && (
                        <span className="block text-[12px] font-semibold text-warning-text">
                          {t('returnedUnits', { count: line.returnedQuantity })}
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2.5 text-right tabular-nums">{line.quantity}</td>
                    <td className="px-3 py-2.5 text-right whitespace-nowrap tabular-nums">{formatMoney(line.unitPrice)}</td>
                    {sale.discount > 0 && (
                      <td className="px-3 py-2.5 text-right whitespace-nowrap text-secondary tabular-nums">
                        {line.discountShare ? `−${formatMoney(line.discountShare)}` : '—'}
                      </td>
                    )}
                    <td className="py-2.5 pl-3 text-right font-semibold whitespace-nowrap tabular-nums">{formatMoney(line.total)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <dl className="mt-4 flex flex-col gap-1.5 border-t border-divider pt-4 text-[15px]">
            <Row label={t('subtotal')} value={formatMoney(sale.subtotal)} />
            {sale.discount > 0 && <Row label={t('discount')} value={`−${formatMoney(sale.discount)}`} />}
            <Row label={t('total')} value={formatMoney(sale.total)} strong />
            {sale.refunded > 0 && <Row label={t('refunded')} value={`−${formatMoney(sale.refunded)}`} tone="error" />}
            {sale.refunded > 0 && <Row label={t('net')} value={formatMoney(netOf(sale))} strong />}
          </dl>
        </Card>

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title={t('paymentsTitle')} />
            <ul className="flex flex-col gap-3">
              {sale.payments.map((payment) => (
                <li key={payment.id} className="flex flex-col gap-0.5">
                  <span className="flex items-center justify-between gap-3">
                    <MethodBadge name={payment.name} type={payment.type} />
                    <span className="font-semibold tabular-nums">{formatMoney(payment.amount)}</span>
                  </span>
                  {payment.tendered !== null && changeOf(payment) > 0 && (
                    <span className="pl-6 text-[13px] text-secondary">
                      {t('tendered', { tendered: formatMoney(payment.tendered), change: formatMoney(changeOf(payment)) })}
                    </span>
                  )}
                  {payment.reference && (
                    <span className="pl-6 text-[13px] text-secondary">{t('reference', { reference: payment.reference })}</span>
                  )}
                </li>
              ))}
            </ul>
          </Card>
          <Card>
            <CardHeader title={t('infoTitle')} />
            <dl className="flex flex-col gap-2 text-[15px]">
              {sale.customerId && can('customer.view') ? (
                <div className="flex items-start justify-between gap-4">
                  <dt className="text-secondary">{t('customer')}</dt>
                  <dd className="text-right">
                    <Link href={`${base}clientes/${sale.customerId}/`} className="font-semibold text-primary hover:underline">
                      {sale.customerName}
                    </Link>
                  </dd>
                </div>
              ) : (
                <Row
                  label={t('customer')}
                  value={sale.customerName ? `${sale.customerName}${sale.customerPhone ? ` · ${sale.customerPhone}` : ''}` : '—'}
                />
              )}
              <Row label={t('register')} value={sale.cashRegisterName} />
              {sale.orderNumber && <Row label={t('order')} value={sale.orderNumber} />}
              {sale.note && <Row label={t('note')} value={sale.note} />}
            </dl>
            {canIn('cash.view_all_sessions', sale.branchId) && (
              <Link
                href={`${base}caja/sesiones/${sale.cashSessionId}/?sucursal=${sale.branchId}`}
                className="mt-3 inline-block text-sm font-semibold text-primary hover:underline"
              >
                {t('session')}
              </Link>
            )}
          </Card>
        </div>
      </div>

      {sale.returns.length > 0 && (
        <Card>
          <CardHeader title={t('returnsTitle', { count: sale.returns.length })} />
          <ul className="flex flex-col divide-y divide-divider-soft">
            {sale.returns.map((item) => (
              <li key={item.id} className="flex flex-wrap items-start gap-3 py-3">
                <Undo2 className="mt-0.5 size-4 text-secondary" />
                <span className="flex min-w-0 flex-1 flex-col">
                  <span className="font-semibold">
                    {item.lines
                      .map((line) => `${line.quantity} × ${line.productName}${line.variantLabel ? ` (${line.variantLabel})` : ''}`)
                      .join(', ')}
                  </span>
                  <span className="text-[13px] text-secondary">
                    {[item.reason, item.userName, dateTime(item.createdAt)].join(' · ')}
                  </span>
                </span>
                <span className="text-right">
                  <span className="block font-bold text-error-text tabular-nums">−{formatMoney(item.refundAmount)}</span>
                  <span className="block text-[13px] text-secondary">{item.refundMethodName}</span>
                </span>
              </li>
            ))}
          </ul>
        </Card>
      )}

      {cancelling && <CancelDialog sale={sale} onClose={() => setCancelling(false)} />}
    </div>
  );
}

function Row({ label, value, strong, tone }: { label: string; value: string; strong?: boolean; tone?: 'error' }) {
  return (
    <div className="flex items-start justify-between gap-4">
      <dt className="text-secondary">{label}</dt>
      <dd className={cn('text-right tabular-nums', strong && 'text-lg font-bold', tone === 'error' && 'text-error-text')}>{value}</dd>
    </div>
  );
}

/** VEN-R8: the whole sale, with a reason; stock goes back and the register stops counting it. */
function CancelDialog({ sale, onClose }: { sale: Sale; onClose: () => void }) {
  const t = useTranslations('panel.sales.detail');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const cancel = useCancelSale();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [idempotencyKey] = useState(() => uuidv7());

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError(errorText('reasonRequired'));
      return;
    }
    try {
      await cancel.mutateAsync({ id: sale.id, reason: reason.trim(), idempotencyKey });
      toast.success(t('cancelled', { number: sale.number }));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !cancel.isPending && onClose()}
      title={t('cancelTitle', { number: sale.number })}
      closeLabel={common('close')}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('cancelMessage', { total: formatMoney(sale.total) })}</p>
        <Field htmlFor="cancel-reason" label={t('cancelReason')} error={error ?? undefined}>
          <Textarea
            id="cancel-reason"
            rows={3}
            maxLength={300}
            autoFocus
            value={reason}
            invalid={Boolean(error)}
            onChange={(event) => {
              setReason(event.target.value);
              setError(null);
            }}
          />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={cancel.isPending}>
            {common('back')}
          </Button>
          <Button type="submit" variant="danger" loading={cancel.isPending}>
            {t('cancelConfirm')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
