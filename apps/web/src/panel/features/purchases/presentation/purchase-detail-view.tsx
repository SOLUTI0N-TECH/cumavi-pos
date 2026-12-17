'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  cn,
  ConfirmDialog,
  Dialog,
  EmptyState,
  Field,
  formatMoney,
  Input,
  StatusPill,
  Textarea,
} from '@cumavi-pos/ui';
import { AlertTriangle, ArrowLeft, CheckCircle2, FileText, MessageCircle, PackageCheck, Pencil, Truck, Wallet, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { whatsappLink } from '@/panel/features/customers/domain/customer';
import { useBranchNames } from '@/panel/features/inventory/presentation/transfers-view';
import { boliviaToday } from '@/panel/shared/dates';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import {
  balanceOf,
  cancelOutcome,
  cancelProblem,
  isOverdue,
  lineNet,
  orderActions,
  pendingOf,
  type PurchaseOrder,
  receivedTotal,
  unitsOf,
} from '../domain/purchase';
import { receiptProblems } from '../domain/purchase-draft';
import { supplierWhatsApp } from '../domain/supplier';
import { PaymentDialog } from './payment-dialog';
import { usePurchaseMessage } from './purchase-document-view';
import { paymentTones, purchaseTones } from './purchases-layout';
import { usePurchaseMutations, usePurchaseOrder } from './use-purchases';

/** Detail of a purchase order: confirm, receive in parts, pay, cancel or close (N9). */
export function PurchaseDetailView({ orderId }: { orderId: string }) {
  const t = useTranslations('panel.purchases.detail');
  const { business } = useActiveBusiness();
  const order = usePurchaseOrder(orderId);

  return (
    <RequirePermission anyOf={['purchase.view']}>
      {order.isPending ? (
        <PageSkeleton />
      ) : order.isError && isApiError(order.error) && order.error.code === 'purchaseOrderNotFound' ? (
        <EmptyState
          icon={<Truck className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/compras/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : order.isError ? (
        <LoadError error={order.error} onRetry={() => order.refetch()} />
      ) : (
        <PurchaseDetail order={order.data} />
      )}
    </RequirePermission>
  );
}

type Dialogs = 'confirm' | 'cancel' | 'pay' | null;

function PurchaseDetail({ order }: { order: PurchaseOrder }) {
  const t = useTranslations('panel.purchases.detail');
  const statuses = useTranslations('panel.purchases.statuses');
  const payments = useTranslations('panel.purchases.paymentStatuses');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const dateTime = useDateTime();
  const branchName = useBranchNames();
  const { business, branch, branches, can, canIn, selectBranch } = useActiveBusiness();
  const { confirm } = usePurchaseMutations();
  const [dialog, setDialog] = useState<Dialogs>(null);
  const message = usePurchaseMessage(order);
  const actions = orderActions(order);
  const units = unitsOf(order.lines);
  const due = balanceOf(order);
  const counts = order.status !== 'draft' && order.status !== 'cancelled';
  const overdue = counts && isOverdue(order, boliviaToday());
  const inDestination = branch?.id === order.branchId;
  const canReceive = actions.receive && inDestination && canIn('purchase.receive', order.branchId);
  // The member works in the destination too: offer to switch there to receive.
  const destinationOfMember = branches.find((candidate) => candidate.id === order.branchId);
  const whatsapp = supplierWhatsApp({ phone: order.supplierPhone });
  const base = `/panel/${business.slug}/compras/`;
  const date = (value: string) => new Date(`${value}T12:00:00Z`).toLocaleDateString('es-BO', { day: 'numeric', month: 'long', year: 'numeric' });

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link href={base} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
            <ArrowLeft className="size-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap items-center gap-2">
            <h1 className="mr-1 text-2xl font-bold tracking-tight sm:text-[28px]">{order.number}</h1>
            <StatusPill tone={purchaseTones[order.status]} dot>
              {statuses(order.status)}
            </StatusPill>
            {counts && <StatusPill tone={paymentTones[order.paymentStatus]}>{payments(order.paymentStatus)}</StatusPill>}
          </div>
          <p className="text-[15px] text-secondary">{t('subtitle', { supplier: order.supplierName, branch: branchName(order.branchId) })}</p>
        </div>
        <div className="flex flex-wrap gap-2">
          {whatsapp && order.status !== 'draft' && order.status !== 'cancelled' && (
            <a
              href={whatsappLink(whatsapp, message)}
              target="_blank"
              rel="noopener noreferrer"
              className={buttonClasses('secondary', 'sm')}
            >
              <MessageCircle className="size-4" />
              {t('whatsapp')}
            </a>
          )}
          <Link href={`${base}${order.id}/documento/`} className={buttonClasses('secondary', 'sm')}>
            <FileText className="size-4" />
            {t('document')}
          </Link>
          {actions.cancel && can('purchase.cancel') && (
            <Button size="sm" variant="secondary" onClick={() => setDialog('cancel')}>
              <XCircle className="size-4" />
              {t(cancelOutcome(order) === 'close' ? 'close' : 'cancel')}
            </Button>
          )}
          {actions.edit && can('purchase.create') && (
            <Link href={`${base}${order.id}/editar/`} className={buttonClasses('secondary', 'sm')}>
              <Pencil className="size-4" />
              {t('edit')}
            </Link>
          )}
          {actions.confirm && can('purchase.confirm') && (
            <Button size="sm" onClick={() => setDialog('confirm')}>
              <CheckCircle2 className="size-4" />
              {t('confirm')}
            </Button>
          )}
          {actions.pay && can('purchase.pay') && (
            <Button size="sm" onClick={() => setDialog('pay')}>
              <Wallet className="size-4" />
              {t('pay')}
            </Button>
          )}
        </div>
      </div>

      {order.status === 'draft' && (
        <Notice tone="info" icon={<FileText className="size-5 shrink-0" />}>
          {can('purchase.confirm') ? t('draftNotice') : t('draftNoticeNoConfirm')}
        </Notice>
      )}
      {order.status === 'cancelled' && (
        <Notice tone="error" icon={<XCircle className="size-5 shrink-0" />}>
          {t('cancelledNotice', { name: order.closedBy ?? 'none', reason: order.cancelReason ?? '' })}
        </Notice>
      )}
      {order.closedWithPending && (
        <Notice tone="warning" icon={<AlertTriangle className="size-5 shrink-0" />}>
          {t('closedNotice', { name: order.closedBy ?? '', reason: order.cancelReason ?? '' })}
        </Notice>
      )}
      {overdue && (
        <Notice tone="error" icon={<AlertTriangle className="size-5 shrink-0" />}>
          {t('overdueNotice', { amount: formatMoney(due), date: date(order.dueDate!) })}
        </Notice>
      )}
      {actions.receive && !inDestination && (
        <Notice tone="warning" icon={<Truck className="size-5 shrink-0" />}>
          <span className="flex-1">{t('receiveElsewhere', { branch: branchName(order.branchId) })}</span>
          {destinationOfMember && canIn('purchase.receive', destinationOfMember.id) && (
            <Button size="sm" variant="secondary" onClick={() => selectBranch(destinationOfMember.id)}>
              {t('switchToReceive', { branch: destinationOfMember.name })}
            </Button>
          )}
        </Notice>
      )}

      <dl className="grid gap-4 rounded-2xl border border-divider bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Info label={t('createdBy')} value={`${order.createdBy} · ${dateTime(order.createdAt)}`} />
        <Info
          label={t('confirmedBy')}
          value={order.confirmedAt ? `${order.confirmedBy ?? ''} · ${dateTime(order.confirmedAt)}` : '—'}
        />
        <Info label={t('expectedDate')} value={order.expectedDate ? date(order.expectedDate) : '—'} />
        <Info label={t('dueDate')} value={order.dueDate ? date(order.dueDate) : '—'} />
        {order.note && <Info label={t('note')} value={order.note} className="sm:col-span-2 lg:col-span-4" />}
      </dl>

      {/* A new receipt resets the quantities to what is still pending. */}
      {canReceive && <ReceiveCard key={order.receipts.length} order={order} />}

      <Card>
        <CardHeader
          title={t('linesTitle')}
          description={
            counts ? t('unitsReceived', { received: units.received, ordered: units.ordered }) : t('units', { count: units.ordered })
          }
        />
        <LinesTable order={order} />
      </Card>

      {counts && (
        <div className="grid gap-5 lg:grid-cols-2">
          <Card>
            <CardHeader
              title={t('paymentsTitle')}
              description={due > 0 ? t('dueOf', { due: formatMoney(due), total: formatMoney(order.total) }) : t('paidInFull')}
              action={
                actions.pay && can('purchase.pay') ? (
                  <Button size="sm" variant="secondary" onClick={() => setDialog('pay')}>
                    {t('pay')}
                  </Button>
                ) : undefined
              }
            />
            {order.payments.length === 0 ? (
              <p className="text-sm text-secondary">{t('noPayments')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-divider-soft">
                {order.payments.map((payment) => (
                  <li key={payment.id} className="flex items-start justify-between gap-3 py-2.5">
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold">
                        {payment.methodName}
                        {payment.cashRegisterName && <span className="font-normal text-secondary"> · {t('fromRegister', { register: payment.cashRegisterName })}</span>}
                      </span>
                      <span className="text-[13px] text-secondary">
                        {[payment.reference, payment.userName, dateTime(payment.createdAt)].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">{formatMoney(payment.amount)}</span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
          <Card>
            <CardHeader title={t('receiptsTitle')} />
            {order.receipts.length === 0 ? (
              <p className="text-sm text-secondary">{t('noReceipts')}</p>
            ) : (
              <ul className="flex flex-col divide-y divide-divider-soft">
                {order.receipts.map((receipt) => (
                  <li key={receipt.id} className="flex items-start justify-between gap-3 py-2.5">
                    <span className="flex min-w-0 flex-col">
                      <span className="font-semibold">{t('receiptBy', { name: receipt.userName })}</span>
                      <span className="text-[13px] text-secondary">
                        {[dateTime(receipt.createdAt), receipt.note].filter(Boolean).join(' · ')}
                      </span>
                    </span>
                    <span className="font-semibold whitespace-nowrap tabular-nums">
                      {t('units', { count: receipt.lines.reduce((sum, line) => sum + line.quantity, 0) })}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </Card>
        </div>
      )}

      <ConfirmDialog
        open={dialog === 'confirm'}
        onOpenChange={(open) => !open && setDialog(null)}
        title={t('confirmTitle', { number: order.number })}
        message={t('confirmMessage', { total: formatMoney(order.total), supplier: order.supplierName })}
        confirmLabel={t('confirm')}
        cancelLabel={common('cancel')}
        closeLabel={common('close')}
        errorText={errorText}
        onConfirm={async () => {
          await confirm.mutateAsync(order.id);
          toast.success(t('confirmed', { number: order.number }));
        }}
      />
      {dialog === 'cancel' && <CancelDialog order={order} onClose={() => setDialog(null)} />}
      {dialog === 'pay' && <PaymentDialog order={order} onClose={() => setDialog(null)} />}
    </div>
  );
}

function Notice({
  tone,
  icon,
  children,
}: {
  tone: 'info' | 'warning' | 'error';
  icon: ReactNode;
  children: ReactNode;
}) {
  const tones = {
    info: 'bg-info-surface text-info-text',
    warning: 'bg-warning-surface text-warning-text',
    error: 'bg-error-surface text-error-text',
  };
  return <div className={cn('flex flex-wrap items-center gap-3 rounded-2xl px-4 py-3 text-[15px]', tones[tone])}>{icon}{children}</div>;
}

function Info({ label, value, className }: { label: string; value: string; className?: string }) {
  return (
    <div className={cn('flex min-w-0 flex-col gap-0.5', className)}>
      <dt className="text-[13px] font-semibold text-secondary">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  );
}

function LinesTable({ order }: { order: PurchaseOrder }) {
  const t = useTranslations('panel.purchases.detail');
  const counts = order.status !== 'draft' && order.status !== 'cancelled';
  const due = balanceOf(order);
  const span = counts ? 6 : 4;
  return (
    <div className="overflow-x-auto rounded-xl border border-divider">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
          <tr>
            <th className="px-3 py-2">{t('columns.product')}</th>
            <th className="px-3 py-2 text-right">{t('columns.ordered')}</th>
            {counts && <th className="px-3 py-2 text-right">{t('columns.received')}</th>}
            {counts && <th className="px-3 py-2 text-right">{t('columns.pending')}</th>}
            <th className="px-3 py-2 text-right">{t('columns.unitCost')}</th>
            <th className="px-3 py-2 text-right">{t('columns.discount')}</th>
            <th className="px-3 py-2 text-right">{t('columns.total')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider-soft">
          {order.lines.map((line) => {
            const pending = pendingOf(line);
            return (
              <tr key={line.id}>
                <td className="px-3 py-2">
                  <span className="block font-semibold">{line.productName}</span>
                  <span className="block text-[13px] text-secondary">{[line.variantLabel, line.sku].filter(Boolean).join(' · ')}</span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{line.quantity}</td>
                {counts && <td className="px-3 py-2 text-right tabular-nums">{line.quantityReceived}</td>}
                {counts && (
                  <td className={cn('px-3 py-2 text-right font-semibold tabular-nums', pending > 0 && !order.closedWithPending && 'text-warning-text')}>
                    {pending || '—'}
                  </td>
                )}
                <td className="px-3 py-2 text-right tabular-nums">{formatMoney(line.unitCost)}</td>
                <td className="px-3 py-2 text-right tabular-nums">{line.discount ? `−${formatMoney(line.discount)}` : '—'}</td>
                <td className="px-3 py-2 text-right font-semibold tabular-nums">{formatMoney(lineNet(line))}</td>
              </tr>
            );
          })}
        </tbody>
        <tfoot className="border-t border-divider text-[15px]">
          <FootRow span={span} label={t('subtotal')} value={formatMoney(order.subtotal)} />
          {order.discount > 0 && <FootRow span={span} label={t('discount')} value={`−${formatMoney(order.discount)}`} />}
          {order.tax > 0 && <FootRow span={span} label={t('tax')} value={formatMoney(order.tax)} />}
          <FootRow span={span} label={t(order.closedWithPending ? 'totalReceivedOnly' : 'total')} value={formatMoney(order.total)} strong />
          {counts && order.paid > 0 && <FootRow span={span} label={t('paid')} value={`−${formatMoney(order.paid)}`} />}
          {counts && <FootRow span={span} label={t('balance')} value={formatMoney(due)} strong={due > 0} />}
        </tfoot>
      </table>
    </div>
  );
}

function FootRow({ span, label, value, strong = false }: { span: number; label: string; value: string; strong?: boolean }) {
  return (
    <tr className={cn(strong && 'font-bold')}>
      <td colSpan={span} className={cn('px-3 py-1.5 text-right', !strong && 'text-secondary')}>
        {label}
      </td>
      <td className="px-3 py-1.5 text-right whitespace-nowrap tabular-nums">{value}</td>
    </tr>
  );
}

/** COM-R3: what arrived per line, up to what is pending; stock and cost update at once. */
function ReceiveCard({ order }: { order: PurchaseOrder }) {
  const t = useTranslations('panel.purchases.receive');
  const errorText = useErrorText();
  const { receive } = usePurchaseMutations();
  const open = order.lines.filter((line) => pendingOf(line) > 0);
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(open.map((line) => [line.id, String(pendingOf(line))])),
  );
  const [note, setNote] = useState('');
  const [receiptId, setReceiptId] = useState(() => uuidv7());
  const problems = receiptProblems(
    open.map((line) => ({ id: line.id, pending: pendingOf(line) })),
    quantities,
  );
  const pendingTotal = open.reduce((sum, line) => sum + pendingOf(line), 0);
  const invalid = problems.errors.size > 0;

  async function submit() {
    if (invalid || problems.empty) return;
    try {
      const updated = await receive.mutateAsync({
        id: order.id,
        input: {
          id: receiptId,
          lines: open.map((line) => ({ orderLineId: line.id, quantity: Number(quantities[line.id]?.trim() || 0) })),
          note: note.trim() || undefined,
        },
      });
      toast.success(t(updated.status === 'received' ? 'receivedAll' : 'receivedPart', { number: order.number, count: problems.units }));
      setReceiptId(uuidv7());
      setNote('');
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader title={t('title')} description={t('hint')} />
      <div className="overflow-x-auto rounded-xl border border-divider">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
            <tr>
              <th className="px-3 py-2">{t('columns.product')}</th>
              <th className="px-3 py-2 text-right">{t('columns.pending')}</th>
              <th className="px-3 py-2">{t('columns.arrived')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider-soft">
            {open.map((line) => {
              const name = line.variantLabel ? `${line.productName} · ${line.variantLabel}` : line.productName;
              return (
                <tr key={line.id}>
                  <td className="px-3 py-2">
                    <span className="block font-semibold">{line.productName}</span>
                    <span className="block text-[13px] text-secondary">{[line.variantLabel, line.sku].filter(Boolean).join(' · ')}</span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{pendingOf(line)}</td>
                  <td className="px-3 py-2">
                    <Input
                      className="h-9 w-24 px-3 text-sm"
                      inputMode="numeric"
                      aria-label={t('arrivedOf', { name })}
                      value={quantities[line.id] ?? ''}
                      invalid={problems.errors.has(line.id)}
                      onChange={(event) => setQuantities((current) => ({ ...current, [line.id]: event.target.value }))}
                    />
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>
      {invalid && (
        <p role="alert" className="mt-2 text-[13px] text-error-text">
          {t('invalid')}
        </p>
      )}
      {!invalid && !problems.empty && problems.units < pendingTotal && (
        <p role="status" className="mt-3 rounded-xl bg-warning-surface px-4 py-3 text-sm text-warning-text">
          {t('partialWarning', { count: pendingTotal - problems.units })}
        </p>
      )}
      <Field htmlFor="receipt-note" label={t('note')} hint={t('noteHint')} className="mt-4">
        <Textarea id="receipt-note" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div className="mt-4 flex justify-end">
        <Button loading={receive.isPending} disabled={invalid || problems.empty} onClick={submit}>
          <PackageCheck className="size-4" />
          {t('submit', { count: problems.units })}
        </Button>
      </div>
    </Card>
  );
}

/** COM-R6: cancel an order, or close it keeping what arrived. */
function CancelDialog({ order, onClose }: { order: PurchaseOrder; onClose: () => void }) {
  const t = useTranslations('panel.purchases.cancel');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { cancel } = usePurchaseMutations();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);
  const outcome = cancelOutcome(order);
  const blocked = cancelProblem(order);
  const units = unitsOf(order.lines);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!reason.trim()) {
      setError(errorText('reasonRequired'));
      return;
    }
    try {
      await cancel.mutateAsync({ id: order.id, reason: reason.trim() });
      toast.success(t(outcome === 'close' ? 'closed' : 'cancelled', { number: order.number }));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !cancel.isPending && onClose()}
      title={t(outcome === 'close' ? 'closeTitle' : 'cancelTitle', { number: order.number })}
      closeLabel={common('close')}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">
          {outcome === 'close'
            ? t('closeMessage', { pending: units.pending, total: formatMoney(receivedTotal(order)) })
            : t('cancelMessage')}
        </p>
        {blocked ? (
          <p role="alert" className="rounded-xl bg-error-surface px-4 py-3 text-sm text-error-text">
            {t('blocked', { paid: formatMoney(order.paid), received: formatMoney(receivedTotal(order)) })}
          </p>
        ) : (
          <Field htmlFor="purchase-cancel-reason" label={t('reason')} error={error ?? undefined}>
            <Textarea
              id="purchase-cancel-reason"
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
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={cancel.isPending}>
            {common('back')}
          </Button>
          {!blocked && (
            <Button type="submit" variant="danger" loading={cancel.isPending}>
              {t(outcome === 'close' ? 'closeConfirm' : 'cancelConfirm')}
            </Button>
          )}
        </div>
      </form>
    </Dialog>
  );
}
