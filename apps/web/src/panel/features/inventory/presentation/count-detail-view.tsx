'use client';

import { isApiError } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Chip,
  cn,
  ConfirmDialog,
  Dialog,
  EmptyState,
  formatMoney,
  Input,
  SearchField,
  StatusPill,
  Switch,
} from '@cumavi-pos/ui';
import { ArrowLeft, ClipboardCheck, Printer, ScanBarcode, XCircle } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { normalizeText } from '@/panel/features/catalog/domain/codes';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import {
  adjustmentsOf,
  type CountLine,
  countProgress,
  differenceOf,
  type InventoryCount,
  lineForCode,
  parseCounts,
} from '../domain/count';
import { countTones } from './counts-view';
import { useBranchNames } from './transfers-view';
import { useCount, useCountMutations } from './use-inventory';

type Filter = 'all' | 'pending' | 'differences';

/** A count: type or scan what is on the shelves, save, review the differences and apply (INV-R10 to R13). */
export function CountDetailView({ countId }: { countId: string }) {
  const t = useTranslations('panel.inventory.countDetail');
  const { business } = useActiveBusiness();
  const count = useCount(countId);

  return (
    <RequirePermission anyOf={['stock.count', 'stock.count_apply']}>
      {count.isPending ? (
        <PageSkeleton />
      ) : count.isError && isApiError(count.error) && count.error.code === 'countNotFound' ? (
        <EmptyState
          icon={<ClipboardCheck className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/inventario/conteos/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : count.isError ? (
        <LoadError error={count.error} onRetry={() => count.refetch()} />
      ) : (
        <CountDetail key={count.data.id} count={count.data} />
      )}
    </RequirePermission>
  );
}

const typedOf = (lines: readonly CountLine[]) =>
  Object.fromEntries(lines.map((line) => [line.id, line.counted === null ? '' : String(line.counted)]));

function CountDetail({ count }: { count: InventoryCount }) {
  const t = useTranslations('panel.inventory.countDetail');
  const statuses = useTranslations('panel.inventory.counts.statuses');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const dateTime = useDateTime();
  const branchName = useBranchNames();
  const { business, branch, branches, can, canIn, selectBranch } = useActiveBusiness();
  const { save, cancel } = useCountMutations();
  const [typed, setTyped] = useState<Record<string, string>>(() => typedOf(count.lines));
  const [dirty, setDirty] = useState(false);
  const [blind, setBlind] = useState(false);
  const [filter, setFilter] = useState<Filter>('all');
  const [search, setSearch] = useState('');
  const [scan, setScan] = useState('');
  const [lastScanned, setLastScanned] = useState<string | null>(null);
  const [dialog, setDialog] = useState<'review' | 'cancel' | null>(null);
  const scanInput = useRef<HTMLInputElement>(null);
  const base = `/panel/${business.slug}/inventario/conteos/`;
  const inBranch = branch?.id === count.branchId;
  const editable = count.status === 'in_progress' && inBranch && canIn('stock.count', count.branchId);
  const canApply = count.status === 'in_progress' && inBranch && canIn('stock.count_apply', count.branchId);
  const withCost = can('product.view_cost');
  const branchOfMember = branches.find((candidate) => candidate.id === count.branchId);

  const { values, invalid } = parseCounts(typed);
  // The count as typed right now (saved values replaced by what is on screen).
  const lines = count.lines.map((line) => ({ ...line, counted: line.id in values ? values[line.id]! : line.counted }));
  const progress = countProgress(lines);
  const needle = normalizeText(search);
  const visible = lines.filter((line) => {
    if (filter === 'pending' && line.counted !== null) return false;
    if (filter === 'differences' && !differenceOf(line)) return false;
    return !needle || [line.productName, line.variantLabel, line.sku, line.barcode].some((value) => value && normalizeText(value).includes(needle));
  });

  useEffect(() => {
    if (!dirty) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty]);

  const setCounted = (lineId: string, value: string) => {
    setTyped((current) => ({ ...current, [lineId]: value }));
    setDirty(true);
  };

  function onScan(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const code = scan.trim();
    if (!code) return;
    const line = lineForCode(count.lines, code);
    setScan('');
    if (!line) {
      toast.error(t('scanNotFound', { code }));
      return;
    }
    const current = /^\d+$/.test(typed[line.id]?.trim() ?? '') ? Number(typed[line.id]) : 0;
    setCounted(line.id, String(current + 1));
    setLastScanned(t('scanned', { name: line.variantLabel ? `${line.productName} · ${line.variantLabel}` : line.productName, count: current + 1 }));
  }

  /** Saves what changed since the last save; returns false when something is not valid. */
  async function saveProgress(): Promise<boolean> {
    if (invalid.size > 0) {
      toast.error(t('invalid'));
      return false;
    }
    const changed = count.lines
      .filter((line) => line.id in values && values[line.id] !== line.counted)
      .map((line) => ({ lineId: line.id, counted: values[line.id]! }));
    if (changed.length > 0) await save.mutateAsync({ id: count.id, lines: changed });
    setDirty(false);
    return true;
  }

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex flex-col gap-1">
          <Link href={base} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
            <ArrowLeft className="size-4" />
            {t('back')}
          </Link>
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="text-2xl font-bold tracking-tight sm:text-[28px]">{count.number}</h1>
            <StatusPill tone={countTones[count.status]} dot>
              {statuses(count.status)}
            </StatusPill>
          </div>
          <p className="text-[15px] text-secondary">
            {t('subtitle', { scope: count.categoryName ?? t('allProducts'), branch: branchName(count.branchId) })}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <Link href={`${base}${count.id}/hoja/`} className={buttonClasses('secondary', 'sm')}>
            <Printer className="size-4" />
            {t('sheet')}
          </Link>
          {editable && (
            <Button size="sm" variant="secondary" onClick={() => setDialog('cancel')}>
              <XCircle className="size-4" />
              {t('cancel')}
            </Button>
          )}
        </div>
      </div>

      {count.status === 'in_progress' && !inBranch && (
        <div className="flex flex-wrap items-center gap-3 rounded-2xl bg-warning-surface px-4 py-3 text-[15px] text-warning-text">
          <span className="flex-1">{t('otherBranch', { branch: branchName(count.branchId) })}</span>
          {branchOfMember && (
            <Button size="sm" variant="secondary" onClick={() => selectBranch(branchOfMember.id)}>
              {t('switchBranch', { branch: branchOfMember.name })}
            </Button>
          )}
        </div>
      )}
      {count.status === 'applied' && count.appliedAt && (
        <p className="rounded-2xl bg-success-surface px-4 py-3 text-[15px] text-success-text">
          {t('appliedNotice', { name: count.appliedBy ?? '', date: dateTime(count.appliedAt) })}
        </p>
      )}
      {count.note && <p className="text-[15px] text-secondary">{count.note}</p>}

      <div className="grid gap-4 sm:grid-cols-4">
        <Stat label={t('stats.counted')} value={`${progress.counted} / ${progress.lines}`} />
        <Stat label={t('stats.differences')} value={String(progress.withDifference)} />
        <Stat label={t('stats.surplus')} value={progress.surplus > 0 ? `+${progress.surplus}` : '0'} />
        <Stat
          label={t('stats.shortage')}
          value={progress.shortage > 0 ? `−${progress.shortage}` : '0'}
          tone={progress.shortage > 0 ? 'error' : undefined}
        />
      </div>

      {editable && (
        <div className="flex flex-col gap-2 rounded-2xl border border-divider bg-surface p-4">
          <label htmlFor="count-scan" className="flex items-center gap-2 text-[15px] font-semibold">
            <ScanBarcode className="size-5" />
            {t('scanLabel')}
          </label>
          <Input
            ref={scanInput}
            id="count-scan"
            autoComplete="off"
            placeholder={t('scanPlaceholder')}
            value={scan}
            onChange={(event) => setScan(event.target.value)}
            onKeyDown={onScan}
          />
          <p className="text-[13px] text-secondary" role="status">
            {lastScanned ?? t('scanHint')}
          </p>
        </div>
      )}

      <div className="flex flex-col gap-3 md:flex-row md:items-center">
        <SearchField
          value={search}
          onValueChange={setSearch}
          label={t('searchLabel')}
          placeholder={t('searchPlaceholder')}
          clearLabel={common('clearSearch')}
          className="md:flex-1"
        />
        <div className="flex gap-2" role="group" aria-label={t('filter')}>
          {(['all', 'pending', 'differences'] as const).map((value) => (
            <Chip key={value} className="h-9 text-sm" selected={filter === value} onClick={() => setFilter(value)}>
              {t(`filters.${value}`)}
            </Chip>
          ))}
        </div>
        {editable && <Switch checked={blind} onCheckedChange={setBlind} label={t('blind')} description={t('blindHint')} className="md:w-64" />}
      </div>

      {visible.length === 0 ? (
        <p className="text-sm text-secondary">{t('noLines')}</p>
      ) : (
        <div className="overflow-x-auto rounded-xl border border-divider bg-surface">
          <table className="w-full min-w-[560px] border-collapse text-left text-sm">
            <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
              <tr>
                <th className="px-3 py-2">{t('columns.product')}</th>
                {!blind && <th className="px-3 py-2 text-right">{t('columns.expected')}</th>}
                <th className="px-3 py-2">{t('columns.counted')}</th>
                {!blind && <th className="px-3 py-2 text-right">{t('columns.difference')}</th>}
              </tr>
            </thead>
            <tbody className="divide-y divide-divider-soft">
              {visible.map((line) => {
                const difference = differenceOf(line);
                const name = line.variantLabel ? `${line.productName} · ${line.variantLabel}` : line.productName;
                return (
                  <tr key={line.id}>
                    <td className="px-3 py-2">
                      <span className="block font-semibold">{line.productName}</span>
                      <span className="block text-[13px] text-secondary">
                        {[line.variantLabel, line.sku ?? line.barcode].filter(Boolean).join(' · ')}
                      </span>
                    </td>
                    {!blind && <td className="px-3 py-2 text-right tabular-nums">{line.expected}</td>}
                    <td className="px-3 py-2">
                      {editable ? (
                        <Input
                          className="h-9 w-24 px-3 text-sm"
                          inputMode="numeric"
                          aria-label={t('countedOf', { name })}
                          value={typed[line.id] ?? ''}
                          invalid={invalid.has(line.id)}
                          onChange={(event) => setCounted(line.id, event.target.value)}
                        />
                      ) : (
                        <span className="tabular-nums">{line.counted ?? '—'}</span>
                      )}
                    </td>
                    {!blind && (
                      <td
                        className={cn(
                          'px-3 py-2 text-right font-semibold tabular-nums',
                          difference !== null && difference > 0 && 'text-success-text',
                          difference !== null && difference < 0 && 'text-error-text',
                        )}
                      >
                        {difference === null ? '—' : difference > 0 ? `+${difference}` : difference === 0 ? '0' : `−${-difference}`}
                      </td>
                    )}
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      )}

      {editable && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64 print:hidden">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
            <span className="mr-auto text-sm text-secondary">
              {dirty ? t('unsaved') : t('progress', { counted: progress.counted, lines: progress.lines })}
            </span>
            <Button
              variant="secondary"
              loading={save.isPending}
              disabled={!dirty}
              onClick={async () => {
                try {
                  if (await saveProgress()) toast.success(t('saved'));
                } catch (error) {
                  toast.error(errorText(error));
                }
              }}
            >
              {t('save')}
            </Button>
            {canApply && (
              <Button disabled={progress.counted === 0 || invalid.size > 0} onClick={() => setDialog('review')}>
                <ClipboardCheck className="size-4" />
                {t('review')}
              </Button>
            )}
          </div>
        </div>
      )}

      {dialog === 'review' && (
        <ReviewDialog count={count} lines={lines} withCost={withCost} onSave={saveProgress} onClose={() => setDialog(null)} />
      )}
      <ConfirmDialog
        open={dialog === 'cancel'}
        onOpenChange={(open) => !open && setDialog(null)}
        title={t('cancelTitle', { number: count.number })}
        message={t('cancelMessage')}
        confirmLabel={t('cancel')}
        cancelLabel={common('back')}
        closeLabel={common('close')}
        tone="danger"
        errorText={errorText}
        onConfirm={async () => {
          await cancel.mutateAsync(count.id);
          setDirty(false);
          toast.success(t('cancelled', { number: count.number }));
        }}
      />
    </div>
  );
}

function Stat({ label, value, tone }: { label: string; value: string; tone?: 'error' }) {
  return (
    <div className="flex flex-col gap-0.5 rounded-2xl border border-divider bg-surface px-4 py-3">
      <span className="text-[13px] font-semibold text-secondary">{label}</span>
      <span className={cn('text-xl font-bold tabular-nums', tone === 'error' && 'text-error-text')}>{value}</span>
    </div>
  );
}

/** INV-R12 and INV-R13 before applying: what changes, and that uncounted lines stay as they are. */
function ReviewDialog({
  count,
  lines,
  withCost,
  onSave,
  onClose,
}: {
  count: InventoryCount;
  lines: CountLine[];
  withCost: boolean;
  onSave: () => Promise<boolean>;
  onClose: () => void;
}) {
  const t = useTranslations('panel.inventory.countDetail.reviewDialog');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { apply } = useCountMutations();
  const progress = countProgress(lines);
  const adjustments = adjustmentsOf(lines);
  const pending = progress.lines - progress.counted;
  const byId = new Map(lines.map((line) => [line.id, line]));

  async function confirm() {
    try {
      if (!(await onSave())) return;
      await apply.mutateAsync(count.id);
      toast.success(t('applied', { number: count.number, count: adjustments.length }));
      onClose();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !apply.isPending && onClose()}
      title={t('title', { number: count.number })}
      closeLabel={common('close')}
      className="sm:w-[min(640px,calc(100vw-2rem))]"
    >
      <div className="flex flex-col gap-4">
        <p className="text-[15px] text-secondary">
          {adjustments.length === 0 ? t('noDifferences') : t('summary', { count: adjustments.length, surplus: progress.surplus, shortage: progress.shortage })}
        </p>
        {withCost && progress.value !== null && progress.value !== 0 && (
          <p className={cn('text-[15px] font-semibold', progress.value < 0 ? 'text-error-text' : 'text-success-text')}>
            {t('value', { amount: `${progress.value < 0 ? '−' : '+'}${formatMoney(Math.abs(progress.value))}` })}
          </p>
        )}
        {adjustments.length > 0 && (
          <ul className="max-h-72 divide-y divide-divider-soft overflow-y-auto rounded-xl border border-divider">
            {adjustments.map((adjustment) => {
              const line = byId.get(adjustment.lineId)!;
              return (
                <li key={adjustment.lineId} className="flex items-center justify-between gap-3 px-3 py-2 text-sm">
                  <span className="min-w-0">
                    <span className="block truncate font-semibold">{line.productName}</span>
                    <span className="block text-[13px] text-secondary">
                      {[line.variantLabel, t('expectedCounted', { expected: line.expected, counted: line.counted ?? 0 })].filter(Boolean).join(' · ')}
                    </span>
                  </span>
                  <span className={cn('font-bold tabular-nums', adjustment.delta > 0 ? 'text-success-text' : 'text-error-text')}>
                    {adjustment.delta > 0 ? `+${adjustment.delta}` : `−${-adjustment.delta}`}
                  </span>
                </li>
              );
            })}
          </ul>
        )}
        {pending > 0 && <p className="rounded-xl bg-warning-surface px-4 py-3 text-sm text-warning-text">{t('pending', { count: pending })}</p>}
        <p className="text-[13px] text-secondary">{t('rule')}</p>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={apply.isPending}>
            {common('back')}
          </Button>
          <Button loading={apply.isPending} onClick={confirm}>
            {t('confirm')}
          </Button>
        </div>
      </div>
    </Dialog>
  );
}
