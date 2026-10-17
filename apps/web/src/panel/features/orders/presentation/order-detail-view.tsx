'use client';

import { isApiError } from '@cumavi-pos/api-client';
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
  Input,
  QuantityStepper,
  StatusPill,
  Textarea,
} from '@cumavi-pos/ui';
import { ArrowLeft, Ban, Bike, ClipboardX, MessageCircle, Pencil, Printer, Store, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { ProductThumb } from '@/panel/features/catalog/presentation/products-view';
import { whatsappLink } from '@/panel/features/customers/domain/customer';
import { parseAmount } from '@/panel/features/catalog/domain/product-draft';
import { MethodBadge } from '@/panel/features/payment-methods/presentation/payment-methods-view';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import { applyEdit, canTransition, editProblem, isEditable, nextStatus, type Order, type OrderStatus } from '../domain/order';
import { useOrder, useOrderMutations } from './use-orders';

export const orderTones: Record<OrderStatus, 'info' | 'warning' | 'success' | 'neutral' | 'error'> = {
  new: 'info',
  confirmed: 'warning',
  ready: 'success',
  delivered: 'neutral',
  cancelled: 'error',
};

/** Detail of an online order: lines, customer, delivery, history and actions. */
export function OrderDetailView({ orderId }: { orderId: string }) {
  const t = useTranslations('panel.orders.detail');
  const { business } = useActiveBusiness();
  const order = useOrder(orderId);

  return (
    <RequirePermission anyOf={['order.view']}>
      {order.isPending ? (
        <PageSkeleton />
      ) : order.isError && isApiError(order.error) && order.error.code === 'orderNotFound' ? (
        <EmptyState
          icon={<ClipboardX className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/pedidos/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : order.isError ? (
        <LoadError error={order.error} onRetry={() => order.refetch()} />
      ) : (
        <OrderDetail key={order.data.updatedAt} order={order.data} />
      )}
    </RequirePermission>
  );
}

function OrderDetail({ order }: { order: Order }) {
  const t = useTranslations('panel.orders.detail');
  const orders = useTranslations('panel.orders');
  const errorText = useErrorText();
  const dateTime = useDateTime();
  const { business, branch, can } = useActiveBusiness();
  const { setStatus } = useOrderMutations();
  const [dialog, setDialog] = useState<'confirm' | 'cancel' | null>(null);
  const [editing, setEditing] = useState(false);
  const next = nextStatus(order.status);
  const manage = can('order.manage');
  const base = `/panel/${business.slug}/`;
  const whatsapp = useWhatsAppMessage(order);

  async function advance() {
    if (next === 'confirmed' && order.fulfillment === 'delivery') {
      setDialog('confirm');
      return;
    }
    if (!next) return;
    try {
      await setStatus.mutateAsync({ id: order.id, to: next });
      toast.success(orders(`moved.${next}`, { number: order.number }));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link href={`${base}pedidos/`} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary print:hidden">
            <ArrowLeft className="size-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{t('title', { number: order.number })}</h1>
            <StatusPill tone={orderTones[order.status]} dot>
              {orders(`statuses.${order.status}`)}
            </StatusPill>
          </div>
          <p className="text-[15px] text-secondary">
            {t('placed', { date: dateTime(order.createdAt) })}
            {order.source === 'whatsapp_import' && ` · ${orders('fromWhatsapp')}`}
          </p>
        </div>
        <div className="flex flex-wrap gap-2 print:hidden">
          {order.customer.phone && (
            <a href={whatsappLink(order.customer.phone, whatsapp)} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
              <MessageCircle className="size-4" />
              {t('whatsapp')}
            </a>
          )}
          <Button size="sm" variant="secondary" onClick={() => window.print()}>
            <Printer className="size-4" />
            {t('print')}
          </Button>
          {manage && isEditable(order.status) && !editing && (
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              {t('edit')}
            </Button>
          )}
          {manage && canTransition(order.status, 'cancelled') && (
            <Button size="sm" variant="secondary" onClick={() => setDialog('cancel')}>
              <Ban className="size-4" />
              {t('cancel')}
            </Button>
          )}
          {manage && next && (
            <Button size="sm" loading={setStatus.isPending} onClick={advance}>
              {orders(`actions.${next}`)}
            </Button>
          )}
        </div>
      </div>

      {order.status === 'ready' && (
        <p role="status" className="rounded-xl bg-success-surface px-4 py-3 text-[15px] font-semibold text-success-text">
          {orders('chargeInPos')}
        </p>
      )}
      {order.status === 'cancelled' && order.cancelReason && (
        <p role="status" className="rounded-xl bg-error-surface px-4 py-3 text-[15px] text-error-text">
          {t('cancelledBanner', { reason: order.cancelReason })}
        </p>
      )}
      {order.saleId && can('sale.view_own') && (
        <p className="text-[15px]">
          {t('charged')}{' '}
          <Link href={`${base}ventas/${order.saleId}/`} className="font-semibold text-primary hover:underline">
            {t('sale', { number: order.saleNumber ?? '' })}
          </Link>
        </p>
      )}

      <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
        {editing ? (
          <EditCard order={order} onDone={() => setEditing(false)} />
        ) : (
          <Card>
            <CardHeader title={t('linesTitle', { count: order.lines.reduce((sum, line) => sum + line.quantity, 0) })} />
            <ul className="flex flex-col divide-y divide-divider-soft">
              {order.lines.map((line) => (
                <li key={line.id} className="flex items-center gap-3 py-3">
                  <ProductThumb url={line.imageUrl} />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <Link href={`${base}productos/${line.productId}/`} className="truncate font-semibold hover:underline">
                      {line.productName}
                    </Link>
                    <span className="truncate text-[13px] text-secondary">
                      {[line.variantLabel, line.sku].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className="text-right text-sm whitespace-nowrap">
                    <span className="block text-secondary tabular-nums">
                      {line.quantity} × {formatMoney(line.unitPrice)}
                    </span>
                    <span className="block font-semibold tabular-nums">{formatMoney(line.total)}</span>
                  </span>
                </li>
              ))}
            </ul>
            <dl className="mt-3 flex flex-col gap-1.5 border-t border-divider pt-3 text-[15px]">
              <TotalRow label={t('subtotal')} value={formatMoney(order.subtotal)} />
              {order.fulfillment === 'delivery' && (
                <TotalRow label={t('deliveryFee')} value={order.deliveryFee ? formatMoney(order.deliveryFee) : t('toDefine')} />
              )}
              <TotalRow label={t('total')} value={formatMoney(order.total)} strong />
            </dl>
          </Card>
        )}

        <div className="flex flex-col gap-5">
          <Card>
            <CardHeader title={t('customerTitle')} />
            <dl className="flex flex-col gap-2 text-[15px]">
              <div>
                {order.customerId && can('customer.view') ? (
                  <Link href={`${base}clientes/${order.customerId}/`} className="font-semibold text-primary hover:underline">
                    {order.customer.name}
                  </Link>
                ) : (
                  <span className="font-semibold">{order.customer.name}</span>
                )}
                {order.customer.phone && <span className="block text-secondary">{formatPhone(order.customer.phone)}</span>}
              </div>
              {order.customer.note && (
                <p className="rounded-xl bg-surface-muted px-3 py-2 text-sm">{t('customerNote', { note: order.customer.note })}</p>
              )}
            </dl>
          </Card>
          <Card>
            <CardHeader title={t('deliveryTitle')} />
            <div className="flex flex-col gap-2 text-[15px]">
              <span className="inline-flex items-center gap-2 font-semibold">
                {order.fulfillment === 'delivery' ? <Bike className="size-4" /> : <Store className="size-4" />}
                {orders(`fulfillment.${order.fulfillment}`)}
              </span>
              <span className="text-secondary">
                {order.fulfillment === 'delivery' ? order.customer.address : t('pickupAt', { branch: branch?.name ?? '' })}
              </span>
              <span className="mt-1">
                <MethodBadge name={order.paymentMethod.name} type={order.paymentMethod.type} />
              </span>
            </div>
          </Card>
          <HistoryCard order={order} />
        </div>
      </div>

      {dialog === 'cancel' && <CancelDialog order={order} onClose={() => setDialog(null)} />}
      {dialog === 'confirm' && <ConfirmDeliveryDialog order={order} onClose={() => setDialog(null)} />}
    </div>
  );
}

function TotalRow({ label, value, strong }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className="flex items-center justify-between gap-4">
      <dt className="text-secondary">{label}</dt>
      <dd className={cn('tabular-nums', strong && 'text-lg font-bold')}>{value}</dd>
    </div>
  );
}

function HistoryCard({ order }: { order: Order }) {
  const t = useTranslations('panel.orders.detail');
  const statuses = useTranslations('panel.orders.statuses');
  const dateTime = useDateTime();
  return (
    <Card className="print:hidden">
      <CardHeader title={t('historyTitle')} />
      <ol className="flex flex-col gap-3 border-l-2 border-divider pl-4">
        {order.history.map((change, index) => (
          <li key={index} className="relative text-sm">
            <span className="absolute top-1.5 -left-[21px] size-2.5 rounded-full bg-ink" aria-hidden />
            <span className="block font-semibold">
              {change.from === change.to ? t('edited') : statuses(change.to)}
            </span>
            <span className="block text-[13px] text-secondary">
              {dateTime(change.at)} · {change.by ?? t('byCustomer')}
            </span>
            {change.note && <span className="block text-[13px]">{change.note}</span>}
          </li>
        ))}
      </ol>
    </Card>
  );
}

/** ECO-R10: quantities, removed lines and the delivery fee, while new or confirmed. */
function EditCard({ order, onDone }: { order: Order; onDone: () => void }) {
  const t = useTranslations('panel.orders.detail');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { update } = useOrderMutations();
  const [quantities, setQuantities] = useState<Record<string, number>>(() =>
    Object.fromEntries(order.lines.map((line) => [line.id, line.quantity])),
  );
  const [fee, setFee] = useState(order.deliveryFee ? String(order.deliveryFee) : '');
  const [note, setNote] = useState('');
  const edit = {
    lines: order.lines.map((line) => ({ id: line.id, quantity: quantities[line.id] ?? 0 })),
    deliveryFee: fee.trim() ? parseAmount(fee) : 0,
    note: note.trim() || undefined,
  };
  const problem = editProblem(edit);
  const preview = applyEdit(order, edit);

  async function save() {
    if (problem) return;
    try {
      await update.mutateAsync({ id: order.id, edit });
      toast.success(t('editSaved'));
      onDone();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader title={t('editTitle')} description={t('editHint')} />
      <ul className="flex flex-col divide-y divide-divider-soft">
        {order.lines.map((line) => {
          const quantity = quantities[line.id] ?? 0;
          const name = line.variantLabel ? `${line.productName} · ${line.variantLabel}` : line.productName;
          return (
            <li key={line.id} className={cn('flex flex-wrap items-center gap-3 py-3', quantity === 0 && 'opacity-50')}>
              <span className="flex min-w-0 flex-1 flex-col">
                <span className={cn('truncate font-semibold', quantity === 0 && 'line-through')}>{line.productName}</span>
                <span className="truncate text-[13px] text-secondary">
                  {line.variantLabel || line.sku} · {formatMoney(line.unitPrice)}
                </span>
              </span>
              <QuantityStepper
                quantity={quantity}
                canDecrement={quantity > 0}
                onDecrement={() => setQuantities((current) => ({ ...current, [line.id]: Math.max(0, quantity - 1) }))}
                onIncrement={() => setQuantities((current) => ({ ...current, [line.id]: quantity + 1 }))}
                decrementLabel={t('less', { name })}
                incrementLabel={t('more', { name })}
              />
              <Button
                size="sm"
                variant="ghost"
                aria-label={t('removeLine', { name })}
                title={t('removeLine', { name })}
                onClick={() => setQuantities((current) => ({ ...current, [line.id]: 0 }))}
                className="size-9 px-0"
              >
                <Trash2 className="size-4" />
              </Button>
            </li>
          );
        })}
      </ul>
      <div className="mt-4 grid gap-4 sm:grid-cols-2">
        {order.fulfillment === 'delivery' && (
          <Field htmlFor="order-fee" label={t('deliveryFee')}>
            <Input id="order-fee" inputMode="decimal" value={fee} placeholder="0" onChange={(event) => setFee(event.target.value)} />
          </Field>
        )}
        <Field htmlFor="order-edit-note" label={t('editNote')} className={order.fulfillment === 'delivery' ? '' : 'sm:col-span-2'}>
          <Input id="order-edit-note" maxLength={200} value={note} placeholder={t('editNotePlaceholder')} onChange={(event) => setNote(event.target.value)} />
        </Field>
      </div>
      {problem && <p role="alert" className="mt-3 text-[13px] text-error-text">{errorText(problem)}</p>}
      <div className="mt-4 flex flex-wrap items-center justify-end gap-3">
        <span className="mr-auto font-bold tabular-nums">{t('newTotal', { total: formatMoney(preview.total) })}</span>
        <Button variant="ghost" onClick={onDone} disabled={update.isPending}>
          {common('cancel')}
        </Button>
        <Button loading={update.isPending} disabled={Boolean(problem)} onClick={save}>
          {common('save')}
        </Button>
      </div>
    </Card>
  );
}

function CancelDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const t = useTranslations('panel.orders.detail');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { setStatus } = useOrderMutations();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError(errorText('reasonRequired'));
      return;
    }
    try {
      await setStatus.mutateAsync({ id: order.id, to: 'cancelled', note: reason.trim() });
      toast.success(t('cancelled', { number: order.number }));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !setStatus.isPending && onClose()} title={t('cancelTitle', { number: order.number })} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('cancelMessage')}</p>
        <Field htmlFor="order-cancel-reason" label={t('cancelReason')} error={error ?? undefined}>
          <Textarea
            id="order-cancel-reason"
            rows={3}
            maxLength={200}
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
          <Button variant="ghost" onClick={onClose} disabled={setStatus.isPending}>
            {common('back')}
          </Button>
          <Button type="submit" variant="danger" loading={setStatus.isPending}>
            {t('cancel')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Confirming a delivery sets its fee (manual in v1). */
function ConfirmDeliveryDialog({ order, onClose }: { order: Order; onClose: () => void }) {
  const t = useTranslations('panel.orders.detail');
  const orders = useTranslations('panel.orders');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { setStatus } = useOrderMutations();
  const [fee, setFee] = useState(order.deliveryFee ? String(order.deliveryFee) : '');
  const amount = fee.trim() ? parseAmount(fee) : 0;
  const invalid = !(amount >= 0);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (invalid) return;
    try {
      await setStatus.mutateAsync({ id: order.id, to: 'confirmed', deliveryFee: amount });
      toast.success(orders('moved.confirmed', { number: order.number }));
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !setStatus.isPending && onClose()} title={t('confirmTitle', { number: order.number })} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('confirmMessage', { address: order.customer.address ?? '' })}</p>
        <Field htmlFor="confirm-fee" label={t('deliveryFee')} hint={t('deliveryFeeHint')} error={invalid ? errorText('invalidDeliveryFee') : undefined}>
          <Input id="confirm-fee" inputMode="decimal" autoFocus value={fee} placeholder="0" invalid={invalid} onChange={(event) => setFee(event.target.value)} />
        </Field>
        <p className="font-bold">{t('newTotal', { total: formatMoney(order.subtotal + (invalid ? 0 : amount)) })}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={setStatus.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={setStatus.isPending} disabled={invalid}>
            {orders('actions.confirmed')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Message for the customer, according to the state of the order. */
function useWhatsAppMessage(order: Order): string {
  const t = useTranslations('panel.orders.whatsapp');
  const { business, branch } = useActiveBusiness();
  const branches = useBranches();
  const name = order.customer.name.split(' ')[0] ?? order.customer.name;
  const where = branches.data?.find((candidate) => candidate.id === order.branchId);
  const params = {
    name,
    number: order.number,
    business: business.name,
    total: formatMoney(order.total),
    branch: where?.name ?? branch?.name ?? '',
    address: [where?.address, where?.zone].filter(Boolean).join(', '),
    reason: order.cancelReason ?? '',
  };
  if (order.status === 'cancelled') return t('cancelled', params);
  if (order.status === 'ready') return t(order.fulfillment === 'delivery' ? 'readyDelivery' : 'readyPickup', params);
  if (order.status === 'delivered') return t('delivered', params);
  return t(order.status === 'new' ? 'received' : 'confirmed', params);
}
