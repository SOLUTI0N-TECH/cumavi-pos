'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { Button, buttonClasses, Card, CardHeader, cn, ConfirmDialog, EmptyState, Field, Input, StatusPill, Textarea } from '@cumavi-pos/ui';
import { ArrowLeft, ArrowRight, PackageCheck, Send, Truck, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import { shortageOf, type StockTransfer, transferUnits } from '../domain/stock';
import { transferTones, useBranchNames } from './transfers-view';
import { useInventoryMutations, useTransfer } from './use-inventory';

/** Detail of a transfer: send or cancel a draft in the origin, receive it in the destination. */
export function TransferDetailView({ transferId }: { transferId: string }) {
  const t = useTranslations('panel.inventory.transferDetail');
  const { business } = useActiveBusiness();
  const transfer = useTransfer(transferId);

  return (
    <RequirePermission anyOf={['stock.movements_view', 'stock.transfer_send', 'stock.transfer_receive']}>
      {transfer.isPending ? (
        <PageSkeleton />
      ) : transfer.isError && isApiError(transfer.error) && transfer.error.code === 'transferNotFound' ? (
        <EmptyState
          icon={<Truck className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/inventario/transferencias/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : transfer.isError ? (
        <LoadError error={transfer.error} onRetry={() => transfer.refetch()} />
      ) : (
        <TransferDetail transfer={transfer.data} />
      )}
    </RequirePermission>
  );
}

function TransferDetail({ transfer }: { transfer: StockTransfer }) {
  const t = useTranslations('panel.inventory.transferDetail');
  const statuses = useTranslations('panel.inventory.transfers.statuses');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const dateTime = useDateTime();
  const branchName = useBranchNames();
  const { business, branch, branches, can, selectBranch } = useActiveBusiness();
  const { sendTransfer, cancelTransfer } = useInventoryMutations();
  const [confirm, setConfirm] = useState<'send' | 'cancel' | null>(null);
  const from = branchName(transfer.fromBranchId);
  const to = branchName(transfer.toBranchId);
  const units = transferUnits(transfer);
  const inOrigin = branch?.id === transfer.fromBranchId;
  const inDestination = branch?.id === transfer.toBranchId;
  const canSend = transfer.status === 'draft' && inOrigin && can('stock.transfer_send');
  const canReceive = transfer.status === 'sent' && inDestination && can('stock.transfer_receive');
  // The member works in the destination too: offer to switch there to receive.
  const destinationOfMember = branches.find((candidate) => candidate.id === transfer.toBranchId);

  return (
    <div className="flex flex-col gap-5">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link
            href={`/panel/${business.slug}/inventario/transferencias/`}
            className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
          >
            <ArrowLeft className="size-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{transfer.number}</h1>
            <StatusPill tone={transferTones[transfer.status]} dot>
              {statuses(transfer.status)}
            </StatusPill>
          </div>
          <p className="inline-flex flex-wrap items-center gap-1.5 text-[15px] text-secondary">
            {from}
            <ArrowRight className="size-4" aria-label={t('to')} />
            {to}
          </p>
        </div>
        {canSend && (
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="secondary" onClick={() => setConfirm('cancel')}>
              <XCircle className="size-4" />
              {t('cancel')}
            </Button>
            <Button size="sm" onClick={() => setConfirm('send')}>
              <Send className="size-4" />
              {t('send')}
            </Button>
          </div>
        )}
      </div>

      {transfer.status === 'sent' && !inDestination && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-warning-surface px-4 py-3 text-[15px] text-warning-text">
          <Truck className="size-5 shrink-0" />
          <span className="flex-1">{t('inTransit', { branch: to })}</span>
          {destinationOfMember && (
            <Button size="sm" variant="secondary" onClick={() => selectBranch(destinationOfMember.id)}>
              {t('switchToReceive', { branch: destinationOfMember.name })}
            </Button>
          )}
        </div>
      )}

      <dl className="grid gap-4 rounded-2xl border border-divider bg-surface p-5 sm:grid-cols-2 lg:grid-cols-4">
        <Info label={t('createdBy')} value={`${transfer.createdBy} · ${dateTime(transfer.createdAt)}`} />
        <Info label={t('sentAt')} value={transfer.sentAt ? dateTime(transfer.sentAt) : '—'} />
        <Info
          label={t('receivedAt')}
          value={transfer.receivedAt ? `${transfer.receivedBy ?? ''} · ${dateTime(transfer.receivedAt)}` : '—'}
        />
        <Info label={t('note')} value={transfer.note || '—'} />
      </dl>

      {canReceive ? (
        <ReceiveForm transfer={transfer} />
      ) : (
        <Card>
          <CardHeader
            title={t('linesTitle')}
            description={
              transfer.status === 'received'
                ? t('unitsReceived', units)
                : t('unitsSent', { count: units.sent })
            }
          />
          <LinesSummary transfer={transfer} />
        </Card>
      )}

      <ConfirmDialog
        open={confirm === 'send'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('sendTitle', { number: transfer.number })}
        message={t('sendMessage', { count: units.sent, from, to })}
        confirmLabel={t('send')}
        cancelLabel={common('cancel')}
        closeLabel={common('close')}
        errorText={errorText}
        onConfirm={async () => {
          await sendTransfer.mutateAsync(transfer.id);
          toast.success(t('sent', { number: transfer.number }));
        }}
      />
      <ConfirmDialog
        open={confirm === 'cancel'}
        onOpenChange={(open) => !open && setConfirm(null)}
        title={t('cancelTitle', { number: transfer.number })}
        message={t('cancelMessage')}
        confirmLabel={t('cancel')}
        cancelLabel={common('back')}
        closeLabel={common('close')}
        tone="danger"
        errorText={errorText}
        onConfirm={async () => {
          await cancelTransfer.mutateAsync(transfer.id);
          toast.success(t('cancelled', { number: transfer.number }));
        }}
      />
    </div>
  );
}

function Info({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex min-w-0 flex-col gap-0.5">
      <dt className="text-[13px] font-semibold text-secondary">{label}</dt>
      <dd className="break-words">{value}</dd>
    </div>
  );
}

function LinesSummary({ transfer }: { transfer: StockTransfer }) {
  const t = useTranslations('panel.inventory.transferDetail');
  const received = transfer.status === 'received';
  return (
    <div className="overflow-x-auto rounded-xl border border-divider">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
          <tr>
            <th className="px-3 py-2">{t('columns.product')}</th>
            <th className="px-3 py-2 text-right">{t('columns.sent')}</th>
            {received && <th className="px-3 py-2 text-right">{t('columns.received')}</th>}
            {received && <th className="px-3 py-2 text-right">{t('columns.shortage')}</th>}
          </tr>
        </thead>
        <tbody className="divide-y divide-divider-soft">
          {transfer.lines.map((line) => {
            const shortage = shortageOf(line);
            return (
              <tr key={line.variantId}>
                <td className="px-3 py-2">
                  <span className="block font-semibold">{line.productName}</span>
                  <span className="block text-[13px] text-secondary">
                    {[line.variantLabel, line.sku].filter(Boolean).join(' · ')}
                  </span>
                </td>
                <td className="px-3 py-2 text-right tabular-nums">{line.quantitySent}</td>
                {received && <td className="px-3 py-2 text-right tabular-nums">{line.quantityReceived ?? 0}</td>}
                {received && (
                  <td className={cn('px-3 py-2 text-right font-semibold tabular-nums', shortage > 0 && 'text-error-text')}>
                    {shortage || '—'}
                  </td>
                )}
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}

/** INV-R7: what arrived per line; the difference stays as a shortage in transit. */
function ReceiveForm({ transfer }: { transfer: StockTransfer }) {
  const t = useTranslations('panel.inventory.transferDetail');
  const errorText = useErrorText();
  const { receiveTransfer } = useInventoryMutations();
  const [quantities, setQuantities] = useState<Record<string, string>>(() =>
    Object.fromEntries(transfer.lines.map((line) => [line.variantId, String(line.quantitySent)])),
  );
  const [note, setNote] = useState('');
  const parsed = transfer.lines.map((line) => {
    const raw = quantities[line.variantId]?.trim() ?? '';
    const value = /^\d+$/.test(raw) ? Number(raw) : null;
    return { line, value, invalid: value === null || value > line.quantitySent };
  });
  const invalid = parsed.some((item) => item.invalid);
  const shortage = parsed.reduce((total, item) => total + (item.value === null ? 0 : Math.max(0, item.line.quantitySent - item.value)), 0);

  async function receive() {
    if (invalid) return;
    try {
      await receiveTransfer.mutateAsync({
        id: transfer.id,
        lines: parsed.map((item) => ({ variantId: item.line.variantId, quantityReceived: item.value ?? 0 })),
        note: note.trim() || undefined,
      });
      toast.success(t('received', { number: transfer.number }));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader title={t('receiveTitle')} description={t('receiveHint')} />
      <div className="overflow-x-auto rounded-xl border border-divider">
        <table className="w-full border-collapse text-left text-sm">
          <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
            <tr>
              <th className="px-3 py-2">{t('columns.product')}</th>
              <th className="px-3 py-2 text-right">{t('columns.sent')}</th>
              <th className="px-3 py-2">{t('columns.received')}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-divider-soft">
            {parsed.map(({ line, invalid: lineInvalid }) => {
              const name = line.variantLabel ? `${line.productName} · ${line.variantLabel}` : line.productName;
              return (
                <tr key={line.variantId}>
                  <td className="px-3 py-2">
                    <span className="block font-semibold">{line.productName}</span>
                    <span className="block text-[13px] text-secondary">
                      {[line.variantLabel, line.sku].filter(Boolean).join(' · ')}
                    </span>
                  </td>
                  <td className="px-3 py-2 text-right tabular-nums">{line.quantitySent}</td>
                  <td className="px-3 py-2">
                    <Input
                      className="h-9 w-24 px-3 text-sm"
                      inputMode="numeric"
                      aria-label={t('receivedOf', { name })}
                      value={quantities[line.variantId] ?? ''}
                      invalid={lineInvalid}
                      onChange={(event) =>
                        setQuantities((current) => ({ ...current, [line.variantId]: event.target.value }))
                      }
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
          {t('invalidReceived')}
        </p>
      )}
      {!invalid && shortage > 0 && (
        <p role="status" className="mt-3 rounded-xl bg-warning-surface px-4 py-3 text-sm text-warning-text">
          {t('shortageWarning', { count: shortage })}
        </p>
      )}
      <Field htmlFor="receive-note" label={t('receiveNote')} hint={t('receiveNoteHint')} className="mt-4">
        <Textarea id="receive-note" rows={2} maxLength={500} value={note} onChange={(event) => setNote(event.target.value)} />
      </Field>
      <div className="mt-4 flex justify-end">
        <Button loading={receiveTransfer.isPending} disabled={invalid} onClick={receive}>
          <PackageCheck className="size-4" />
          {t('receive')}
        </Button>
      </div>
    </Card>
  );
}
