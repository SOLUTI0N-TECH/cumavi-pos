'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import { Button, Card, CardHeader, cn, EmptyState, Field, formatMoney, Input, Select, StatusPill, Textarea } from '@cumavi-pos/ui';
import { ArrowLeft, MapPin, PackageSearch, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useSuppliers } from '@/panel/features/purchases/presentation/use-purchases';
import { RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import { ADJUSTMENT_REASONS } from '../domain/stock';
import {
  addLine,
  type AdjustmentMode,
  type EntryKind,
  type LineDraft,
  type LineErrors,
  linesToBatch,
  receiptCost,
  removeLine,
  resultingStock,
  totalUnits,
  updateLine,
  validateLines,
} from '../domain/stock-lines';
import { useInventoryMutations } from './use-inventory';
import { VariantPicker } from './variant-picker';

type Kind = 'receipt' | 'adjustment';

/** Ingreso de mercadería or Ajuste de stock in the active branch (F3 in the app). */
export function StockEntryView({ kind }: { kind: Kind }) {
  return (
    <RequirePermission anyOf={[kind === 'receipt' ? 'stock.receive' : 'stock.adjust']}>
      <StockEntryForm kind={kind} />
    </RequirePermission>
  );
}

function StockEntryForm({ kind }: { kind: Kind }) {
  const t = useTranslations('panel.inventory.entry');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const router = useRouter();
  const { business, branch, can } = useActiveBusiness();
  const { record } = useInventoryMutations();
  const includeCost = kind === 'receipt' && can('product.view_cost');
  const [lines, setLines] = useState<LineDraft[]>([]);
  const [note, setNote] = useState('');
  const [supplierId, setSupplierId] = useState('');
  // A receipt without purchase order can say who sold it (suppliers need purchase.view to be listed).
  const withSupplier = kind === 'receipt' && can('purchase.view');
  const suppliers = useSuppliers({ enabled: withSupplier });
  const [submitted, setSubmitted] = useState(false);
  const [serverErrors, setServerErrors] = useState<LineErrors>({});
  // One key per attempt: retrying after a network error never applies the batch twice.
  const [idempotencyKey, setIdempotencyKey] = useState(() => uuidv7());
  const base = `/panel/${business.slug}/inventario/`;

  const errors = useMemo(
    () => ({ ...(submitted ? validateLines(kind, lines) : {}), ...serverErrors }),
    [kind, lines, submitted, serverErrors],
  );

  useEffect(() => {
    if (lines.length === 0 || record.isPending) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [lines.length, record.isPending]);

  const change = (next: LineDraft[]) => {
    setLines(next);
    setServerErrors({});
  };

  async function save() {
    setSubmitted(true);
    if (Object.keys(validateLines(kind, lines)).length > 0) {
      toast.error(t('fixErrors'));
      return;
    }
    try {
      const batch = linesToBatch(kind, lines, note, { includeCost });
      await record.mutateAsync({ batch: supplierId ? { ...batch, supplierId } : batch, idempotencyKey });
      toast.success(t(kind === 'receipt' ? 'receiptSaved' : 'adjustmentSaved', { count: totalUnits(lines) }));
      setIdempotencyKey(uuidv7());
      router.push(`${base}movimientos/`);
    } catch (error) {
      // The batch was rejected as a whole (INV-R3): nothing changed, so a new key is safe.
      setIdempotencyKey(uuidv7());
      if (isApiError(error) && error.code === 'insufficientStock' && Array.isArray(error.details)) {
        const short = new Map(
          (error.details as { variantId: string; available: number }[]).map((item) => [item.variantId, item.available]),
        );
        setLines(
          lines.map((line) => (short.has(line.variantId) ? { ...line, stock: short.get(line.variantId)! } : line)),
        );
        setServerErrors(
          Object.fromEntries(
            lines.filter((line) => short.has(line.variantId)).map((line) => [`${line.id}.quantity`, 'insufficientStock']),
          ),
        );
      }
      toast.error(errorText(error));
    }
  }

  if (!branch) {
    return <EmptyState icon={<MapPin className="size-7" />} title={t('noBranchTitle')} message={t('noBranchMessage')} />;
  }

  const units = totalUnits(lines);
  const cost = includeCost ? receiptCost(lines) : 0;

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-col gap-1">
        <Link href={base} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
          <ArrowLeft className="size-4" />
          {t('back')}
        </Link>
        <div className="flex flex-wrap items-center gap-3">
          <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{t(`${kind}.title`)}</h1>
          <StatusPill tone="info">
            <MapPin className="size-3.5" />
            {branch.name}
          </StatusPill>
        </div>
        <p className="text-[15px] text-secondary">{t(`${kind}.description`)}</p>
      </div>

      <Card className="overflow-visible">
        <CardHeader title={t('linesTitle')} />
        <VariantPicker onPick={(row) => change(addLine(lines, row, uuidv7))} />
        {lines.length === 0 ? (
          <EmptyState
            className="mt-4"
            dashed
            icon={<PackageSearch className="size-7" />}
            title={t('emptyTitle')}
            message={t('emptyMessage')}
          />
        ) : (
          <LinesTable kind={kind} lines={lines} errors={errors} includeCost={includeCost} onChange={change} />
        )}
        {errors.lines && (
          <p role="alert" className="mt-3 text-[13px] text-error-text">
            {t('emptyTitle')}
          </p>
        )}
      </Card>

      <Card className={cn(withSupplier && 'grid gap-4 md:grid-cols-[minmax(0,320px)_1fr]')}>
        {withSupplier && (
          <Field htmlFor="entry-supplier" label={t('receipt.supplier')} hint={t('receipt.supplierHint')}>
            <Select id="entry-supplier" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
              <option value="">{t('receipt.noSupplier')}</option>
              {suppliers.data
                ?.filter((supplier) => supplier.isActive)
                .map((supplier) => (
                  <option key={supplier.id} value={supplier.id}>
                    {supplier.name}
                  </option>
                ))}
            </Select>
          </Field>
        )}
        <Field htmlFor="entry-note" label={t(`${kind}.noteLabel`)} hint={t(`${kind}.noteHint`)}>
          <Textarea
            id="entry-note"
            rows={2}
            maxLength={500}
            value={note}
            onChange={(event) => setNote(event.target.value)}
          />
        </Field>
      </Card>

      <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64 print:hidden">
        <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
          <span className="mr-auto text-sm text-secondary">
            {t('summary', { lines: lines.length, units })}
            {includeCost && cost > 0 && <> · {t('cost', { amount: formatMoney(cost) })}</>}
          </span>
          <Link href={base} className="text-sm font-semibold text-secondary hover:text-primary">
            {common('cancel')}
          </Link>
          <Button loading={record.isPending} onClick={save}>
            {t(`${kind}.submit`)}
          </Button>
        </div>
      </div>
    </div>
  );
}

/** Lines of a receipt, an adjustment or a transfer, with the stock each one leaves. */
export function LinesTable({
  kind,
  lines,
  errors,
  includeCost,
  onChange,
}: {
  kind: EntryKind;
  lines: LineDraft[];
  errors: LineErrors;
  includeCost: boolean;
  onChange: (lines: LineDraft[]) => void;
}) {
  const t = useTranslations('panel.inventory.entry');
  const validationText = useValidationText();
  const cell = 'h-9 px-3 text-sm';

  return (
    <div className="mt-4 overflow-x-auto rounded-xl border border-divider">
      <table className="w-full min-w-[640px] border-collapse text-left text-sm">
        <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
          <tr>
            <th className="px-3 py-2">{t('columns.product')}</th>
            <th className="px-3 py-2 text-right">{t('columns.stock')}</th>
            {kind === 'adjustment' && <th className="px-3 py-2">{t('columns.mode')}</th>}
            <th className="px-3 py-2">{t('columns.quantity')}</th>
            {includeCost && <th className="px-3 py-2">{t('columns.unitCost')}</th>}
            {kind === 'adjustment' && <th className="px-3 py-2">{t('columns.reason')}</th>}
            <th className="px-3 py-2 text-right">{t('columns.after')}</th>
            <th className="w-10 px-3 py-2" />
          </tr>
        </thead>
        <tbody className="divide-y divide-divider-soft">
          {lines.map((line) => {
            const after = resultingStock(kind, line);
            const quantityError = errors[`${line.id}.quantity`];
            const reasonError = errors[`${line.id}.reason`];
            const costError = errors[`${line.id}.unitCost`];
            const name = line.variantLabel ? `${line.productName} · ${line.variantLabel}` : line.productName;
            const message = quantityError ?? reasonError ?? costError;
            return (
              <tr key={line.id}>
                <td className="min-w-48 px-3 py-2 align-top">
                  <span className="block pt-1.5 font-semibold">{line.productName}</span>
                  <span className="block text-[13px] text-secondary">
                    {[line.variantLabel, line.sku ?? line.barcode].filter(Boolean).join(' · ')}
                  </span>
                  {message && <span className="block text-[12px] text-error-text">{validationText(message)}</span>}
                </td>
                <td className="px-3 py-2 pt-3.5 text-right align-top tabular-nums">{line.stock}</td>
                {kind === 'adjustment' && (
                  <td className="px-3 py-2 align-top">
                    <Select
                      className="w-32 [&_select]:h-9 [&_select]:text-sm"
                      aria-label={`${t('columns.mode')} ${name}`}
                      value={line.mode}
                      onChange={(event) => {
                        const mode = event.target.value as AdjustmentMode;
                        onChange(
                          updateLine(lines, line.id, {
                            mode,
                            quantity: mode === 'count' ? String(line.stock) : '1',
                            reason: mode === 'count' ? 'count' : line.reason === 'count' ? '' : line.reason,
                          }),
                        );
                      }}
                    >
                      {(['add', 'remove', 'count'] as const).map((mode) => (
                        <option key={mode} value={mode}>
                          {t(`modes.${mode}`)}
                        </option>
                      ))}
                    </Select>
                  </td>
                )}
                <td className="px-3 py-2 align-top">
                  <Input
                    className={cn(cell, 'w-24')}
                    inputMode="numeric"
                    aria-label={`${t('columns.quantity')} ${name}`}
                    value={line.quantity}
                    invalid={Boolean(quantityError)}
                    onChange={(event) => onChange(updateLine(lines, line.id, { quantity: event.target.value }))}
                  />
                </td>
                {includeCost && (
                  <td className="px-3 py-2 align-top">
                    <Input
                      className={cn(cell, 'w-28')}
                      inputMode="decimal"
                      aria-label={`${t('columns.unitCost')} ${name}`}
                      value={line.unitCost}
                      invalid={Boolean(costError)}
                      onChange={(event) => onChange(updateLine(lines, line.id, { unitCost: event.target.value }))}
                    />
                  </td>
                )}
                {kind === 'adjustment' && (
                  <td className="px-3 py-2 align-top">
                    {line.mode === 'count' ? (
                      <span className="block pt-2 text-secondary">{t('reasons.count')}</span>
                    ) : (
                      <Select
                        className="w-40 [&_select]:h-9 [&_select]:text-sm"
                        aria-label={`${t('columns.reason')} ${name}`}
                        value={line.reason}
                        invalid={Boolean(reasonError)}
                        onChange={(event) =>
                          onChange(updateLine(lines, line.id, { reason: event.target.value as LineDraft['reason'] }))
                        }
                      >
                        <option value="" disabled>
                          {t('chooseReason')}
                        </option>
                        {ADJUSTMENT_REASONS.filter((reason) => reason !== 'count').map((reason) => (
                          <option key={reason} value={reason}>
                            {t(`reasons.${reason}`)}
                          </option>
                        ))}
                      </Select>
                    )}
                  </td>
                )}
                <td
                  className={cn(
                    'px-3 py-2 pt-3.5 text-right align-top font-semibold tabular-nums',
                    after !== null && after < 0 && 'text-error-text',
                  )}
                >
                  {after ?? '—'}
                </td>
                <td className="px-3 py-2 align-top">
                  <Button
                    size="sm"
                    variant="ghost"
                    aria-label={t('removeLine', { name })}
                    title={t('removeLine', { name })}
                    onClick={() => onChange(removeLine(lines, line.id))}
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
