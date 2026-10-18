'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  cn,
  EmptyState,
  Field,
  formatMoney,
  Input,
  Textarea,
} from '@cumavi-pos/ui';
import { ArrowLeft, PackageSearch, Plus, Trash2, Truck } from 'lucide-react';
import Link from 'next/link';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { useStock } from '@/panel/features/inventory/presentation/use-inventory';
import { VariantPicker } from '@/panel/features/inventory/presentation/variant-picker';
import { SelectField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import type { PurchaseOrder } from '../domain/purchase';
import {
  addPurchaseLine,
  draftLineTotal,
  draftToInput,
  draftTotals,
  emptyDraft,
  linesFromRows,
  orderToDraft,
  parseRequestedLines,
  type PurchaseDraft,
  type PurchaseLineDraft,
  validateDraft,
} from '../domain/purchase-draft';
import { SupplierDialog } from './supplier-dialog';
import { usePurchaseMutations, usePurchaseOrder, useSuppliers } from './use-purchases';

/** Nueva orden de compra, or the editor of a draft (COM-R1). */
export function PurchaseFormView({ orderId }: { orderId: string | null }) {
  return (
    <RequirePermission anyOf={['purchase.create']}>
      {orderId ? <EditOrder orderId={orderId} /> : <NewOrder />}
    </RequirePermission>
  );
}

/** `?proveedor=` preselects the supplier; `?lineas=v1:6,v2:4` (Reposición) prefills the lines. */
function NewOrder() {
  const { branch } = useActiveBusiness();
  const params = useSearchParams();
  const requested = parseRequestedLines(params.get('lineas'));
  const ids = [...requested.keys()];
  const rows = useStock({ variantIds: ids, page: 1, limit: Math.max(1, ids.length) }, { enabled: ids.length > 0 });
  if (ids.length > 0 && rows.isPending) return <PageSkeleton />;
  const initial = emptyDraft(branch?.id ?? '', params.get('proveedor') ?? '');
  return (
    <PurchaseForm
      key={params.toString()}
      order={null}
      initial={{ ...initial, lines: rows.data ? linesFromRows(rows.data.items, requested, uuidv7) : [] }}
    />
  );
}

function EditOrder({ orderId }: { orderId: string }) {
  const t = useTranslations('panel.purchases.form');
  const { business } = useActiveBusiness();
  const order = usePurchaseOrder(orderId);
  if (order.isPending) return <PageSkeleton />;
  if (order.isError) return <LoadError error={order.error} onRetry={() => order.refetch()} />;
  if (order.data.status !== 'draft') {
    return (
      <EmptyState
        icon={<Truck className="size-7" />}
        title={t('notEditableTitle', { number: order.data.number })}
        message={t('notEditableMessage')}
        action={
          <Link href={`/panel/${business.slug}/compras/${order.data.id}/`} className={buttonClasses('secondary')}>
            {t('openOrder', { number: order.data.number })}
          </Link>
        }
      />
    );
  }
  return <PurchaseForm key={order.data.id} order={order.data} initial={orderToDraft(order.data)} />;
}

function PurchaseForm({ order, initial }: { order: PurchaseOrder | null; initial: PurchaseDraft }) {
  const t = useTranslations('panel.purchases.form');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const router = useRouter();
  const { business, branch, can } = useActiveBusiness();
  const branches = useBranches();
  const suppliers = useSuppliers();
  const { create, update, confirm } = usePurchaseMutations();
  const [draft, setDraft] = useState(initial);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState<'draft' | 'confirm' | null>(null);
  const [creatingSupplier, setCreatingSupplier] = useState(false);
  const [idempotencyKey, setIdempotencyKey] = useState(() => uuidv7());
  const base = `/panel/${business.slug}/compras/`;
  const destinations = (branches.data ?? []).filter((candidate) => candidate.isActive || candidate.id === draft.branchId);
  const activeSuppliers = (suppliers.data ?? []).filter((supplier) => supplier.isActive || supplier.id === draft.supplierId);
  const errors = useMemo(() => (submitted ? validateDraft(draft) : {}), [draft, submitted]);
  const totals = draftTotals(draft);
  const [dirty, setDirty] = useState(false);
  const set = (changes: Partial<PurchaseDraft>) => {
    setDraft((current) => ({ ...current, ...changes }));
    setDirty(true);
  };

  useEffect(() => {
    if (!dirty || busy) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, busy]);

  async function save(andConfirm: boolean) {
    setSubmitted(true);
    if (Object.keys(validateDraft(draft)).length > 0) {
      toast.error(t('fixErrors'));
      return;
    }
    setBusy(andConfirm ? 'confirm' : 'draft');
    let saved: PurchaseOrder | null = null;
    try {
      const input = draftToInput(draft);
      saved = order ? await update.mutateAsync({ id: order.id, input }) : await create.mutateAsync({ input, idempotencyKey });
      if (andConfirm) await confirm.mutateAsync(saved.id);
      toast.success(t(andConfirm ? 'confirmed' : order ? 'saved' : 'created', { number: saved.number }));
      router.push(`${base}${saved.id}/`);
    } catch (error) {
      if (saved) {
        // The draft was saved; confirming failed. Open it to confirm from there.
        toast.error(errorText(error));
        router.push(`${base}${saved.id}/`);
        return;
      }
      if (!order && (!isApiError(error) || error.status < 500)) setIdempotencyKey(uuidv7());
      toast.error(errorText(error));
    } finally {
      setBusy(null);
    }
  }

  const back = order ? `${base}${order.id}/` : base;

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-col gap-1">
        <Link href={back} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
          <ArrowLeft className="size-4" />
          {order ? t('backToOrder', { number: order.number }) : t('back')}
        </Link>
        <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">
          {order ? t('editTitle', { number: order.number }) : t('newTitle')}
        </h1>
        <p className="text-[15px] text-secondary">{t('description')}</p>
      </div>

      <Card>
        <div className="grid items-start gap-4 md:grid-cols-2">
          <div className="flex items-end gap-2">
            <SelectField
              id="purchase-supplier"
              label={t('supplier')}
              value={draft.supplierId}
              error={errors.supplierId}
              onChange={(event) => set({ supplierId: event.target.value })}
              className="flex-1"
            >
              <option value="" disabled>
                {suppliers.isPending ? '…' : t('chooseSupplier')}
              </option>
              {activeSuppliers.map((supplier) => (
                <option key={supplier.id} value={supplier.id}>
                  {supplier.name}
                </option>
              ))}
            </SelectField>
            {can('supplier.manage') && (
              <Button
                variant="secondary"
                className={cn('h-12 shrink-0', errors.supplierId && 'mb-6')}
                onClick={() => setCreatingSupplier(true)}
              >
                <Plus className="size-4" />
                {t('newSupplier')}
              </Button>
            )}
          </div>
          <SelectField
            id="purchase-branch"
            label={t('branch')}
            hint={t('branchHint')}
            value={draft.branchId}
            error={errors.branchId}
            onChange={(event) => set({ branchId: event.target.value })}
          >
            <option value="" disabled>
              {t('chooseBranch')}
            </option>
            {destinations.map((candidate) => (
              <option key={candidate.id} value={candidate.id}>
                {candidate.name}
              </option>
            ))}
          </SelectField>
          <DateField
            id="purchase-expected"
            label={t('expectedDate')}
            hint={t('expectedDateHint')}
            value={draft.expectedDate}
            onChange={(expectedDate) => set({ expectedDate })}
          />
          <DateField
            id="purchase-due"
            label={t('dueDate')}
            hint={t('dueDateHint')}
            value={draft.dueDate}
            min={draft.expectedDate || undefined}
            error={errors.dueDate}
            onChange={(dueDate) => set({ dueDate })}
          />
        </div>
      </Card>

      <Card className="overflow-visible">
        <CardHeader title={t('linesTitle')} description={t('linesHint')} />
        <VariantPicker autoFocus={false} onPick={(row) => set({ lines: addPurchaseLine(draft.lines, row, uuidv7) })} />
        {draft.lines.length === 0 ? (
          <EmptyState className="mt-4" dashed icon={<PackageSearch className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
        ) : (
          <LinesEditor
            lines={draft.lines}
            errors={errors}
            showStock={draft.branchId === branch?.id}
            onChange={(lines) => set({ lines })}
          />
        )}
        {errors.lines && (
          <p role="alert" className="mt-3 text-[13px] text-error-text">
            {t('emptyTitle')}
          </p>
        )}
      </Card>

      <div className="grid gap-5 lg:grid-cols-2">
        <Card>
          <Field htmlFor="purchase-note" label={t('note')} hint={t('noteHint')}>
            <Textarea id="purchase-note" rows={4} maxLength={500} value={draft.note} onChange={(event) => set({ note: event.target.value })} />
          </Field>
        </Card>
        <Card>
          <div className="grid gap-4 sm:grid-cols-2">
            <MoneyField id="purchase-discount" label={t('discount')} hint={t('discountHint')} value={draft.discount} error={errors.discount} onChange={(discount) => set({ discount })} />
            <MoneyField id="purchase-tax" label={t('tax')} hint={t('taxHint')} value={draft.tax} error={errors.tax} onChange={(tax) => set({ tax })} />
          </div>
          <dl className="mt-4 flex flex-col gap-1.5 border-t border-divider-soft pt-4 text-[15px]">
            <TotalRow label={t('subtotal')} value={formatMoney(totals.subtotal)} />
            {totals.discount > 0 && <TotalRow label={t('discount')} value={`−${formatMoney(totals.discount)}`} />}
            {totals.tax > 0 && <TotalRow label={t('tax')} value={formatMoney(totals.tax)} />}
            <TotalRow label={t('total')} value={formatMoney(totals.total)} strong />
          </dl>
        </Card>
      </div>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64 print:hidden">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <span className="mr-auto text-sm text-secondary">
            {t('summary', { lines: draft.lines.length, units: totals.units, total: formatMoney(totals.total) })}
          </span>
          <Link href={back} className="text-sm font-semibold text-secondary hover:text-primary">
            {common('cancel')}
          </Link>
          <Button variant={can('purchase.confirm') ? 'secondary' : 'primary'} loading={busy === 'draft'} disabled={busy !== null} onClick={() => save(false)}>
            {t('saveDraft')}
          </Button>
          {can('purchase.confirm') && (
            <Button loading={busy === 'confirm'} disabled={busy !== null} onClick={() => save(true)}>
              {t('saveAndConfirm')}
            </Button>
          )}
        </div>
      </div>

      {creatingSupplier && (
        <SupplierDialog supplier={null} onClose={() => setCreatingSupplier(false)} onSaved={(supplier) => set({ supplierId: supplier.id })} />
      )}
    </div>
  );
}

function TotalRow({ label, value, strong = false }: { label: string; value: string; strong?: boolean }) {
  return (
    <div className={cn('flex items-center justify-between gap-3', strong && 'text-lg font-bold')}>
      <dt className={cn(!strong && 'text-secondary')}>{label}</dt>
      <dd className="tabular-nums">{value}</dd>
    </div>
  );
}

function MoneyField({
  id,
  label,
  hint,
  value,
  error,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const validationText = useValidationText();
  return (
    <Field htmlFor={id} label={label} hint={hint} error={validationText(error)}>
      <Input id={id} inputMode="decimal" placeholder="0" value={value} invalid={Boolean(error)} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

function DateField({
  id,
  label,
  hint,
  value,
  min,
  error,
  onChange,
}: {
  id: string;
  label: string;
  hint?: string;
  value: string;
  min?: string;
  error?: string;
  onChange: (value: string) => void;
}) {
  const validationText = useValidationText();
  return (
    <Field htmlFor={id} label={label} hint={hint} error={validationText(error)}>
      <Input id={id} type="date" value={value} min={min} invalid={Boolean(error)} onChange={(event) => onChange(event.target.value)} />
    </Field>
  );
}

/** Lines of the order: quantity, unit cost, discount and the line total. */
function LinesEditor({
  lines,
  errors,
  showStock,
  onChange,
}: {
  lines: PurchaseLineDraft[];
  errors: Record<string, string>;
  showStock: boolean;
  onChange: (lines: PurchaseLineDraft[]) => void;
}) {
  const t = useTranslations('panel.purchases.form');
  const validationText = useValidationText();
  const cell = 'h-9 px-3 text-sm';
  const update = (id: string, changes: Partial<PurchaseLineDraft>) =>
    onChange(lines.map((line) => (line.id === id ? { ...line, ...changes } : line)));

  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-divider">
      <table className="w-full min-w-[720px] border-collapse text-left text-sm">
        <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
          <tr>
            <th className="px-3 py-2">{t('columns.product')}</th>
            {showStock && <th className="px-3 py-2 text-right">{t('columns.stock')}</th>}
            <th className="px-3 py-2">{t('columns.quantity')}</th>
            <th className="px-3 py-2">{t('columns.unitCost')}</th>
            <th className="px-3 py-2">{t('columns.discount')}</th>
            <th className="px-3 py-2 text-right">{t('columns.total')}</th>
            <th className="w-10 px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-divider-soft">
          {lines.map((line) => {
            const name = line.variantLabel ? `${line.productName} · ${line.variantLabel}` : line.productName;
            const quantityError = errors[`${line.id}.quantity`];
            const costError = errors[`${line.id}.unitCost`];
            const discountError = errors[`${line.id}.discount`];
            const message = quantityError ?? costError ?? discountError;
            const total = draftLineTotal(line);
            return (
              <tr key={line.id}>
                <td className="min-w-48 px-3 py-2 align-top">
                  <span className="block pt-1.5 font-semibold">{line.productName}</span>
                  <span className="block text-[13px] text-secondary">{[line.variantLabel, line.sku].filter(Boolean).join(' · ')}</span>
                  {message && <span className="block text-[12px] text-error-text">{validationText(message)}</span>}
                </td>
                {showStock && <td className="px-3 py-2 pt-3.5 text-right align-top tabular-nums">{line.stock ?? '—'}</td>}
                <td className="px-3 py-2 align-top">
                  <Input
                    className={cn(cell, 'w-20')}
                    inputMode="numeric"
                    aria-label={`${t('columns.quantity')} ${name}`}
                    value={line.quantity}
                    invalid={Boolean(quantityError)}
                    onChange={(event) => update(line.id, { quantity: event.target.value })}
                  />
                </td>
                <td className="px-3 py-2 align-top">
                  <Input
                    className={cn(cell, 'w-24')}
                    inputMode="decimal"
                    aria-label={`${t('columns.unitCost')} ${name}`}
                    value={line.unitCost}
                    invalid={Boolean(costError)}
                    onChange={(event) => update(line.id, { unitCost: event.target.value })}
                  />
                </td>
                <td className="px-3 py-2 align-top">
                  <Input
                    className={cn(cell, 'w-24')}
                    inputMode="decimal"
                    placeholder="0"
                    aria-label={`${t('columns.discount')} ${name}`}
                    value={line.discount}
                    invalid={Boolean(discountError)}
                    onChange={(event) => update(line.id, { discount: event.target.value })}
                  />
                </td>
                <td className="px-3 py-2 pt-3.5 text-right align-top font-semibold whitespace-nowrap tabular-nums">
                  {total === null ? '—' : formatMoney(total)}
                </td>
                <td className="px-3 py-2 align-top">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('removeLine', { name })}
                    title={t('removeLine', { name })}
                    onClick={() => onChange(lines.filter((candidate) => candidate.id !== line.id))}
                    className="size-9 px-0"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
