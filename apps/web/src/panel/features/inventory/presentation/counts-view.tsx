'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import {
  Button,
  Dialog,
  EmptyState,
  Field,
  Select,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
  Textarea,
} from '@cumavi-pos/ui';
import { ClipboardCheck, MapPin, Plus } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useCategories } from '@/panel/features/catalog/presentation/use-catalog';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import type { CountStatus } from '../domain/count';
import { InventoryLayout } from './inventory-layout';
import { useCountMutations, useCounts } from './use-inventory';

export const countTones: Record<CountStatus, 'warning' | 'success' | 'neutral'> = {
  in_progress: 'warning',
  applied: 'success',
  cancelled: 'neutral',
};

/** Inventario → Conteos (B10): counts of the active branch and "Nuevo conteo". */
export function CountsView() {
  const t = useTranslations('panel.inventory.counts');
  const statuses = useTranslations('panel.inventory.counts.statuses');
  const { business, branch, can } = useActiveBusiness();
  const counts = useCounts();
  const dateTime = useDateTime();
  const [creating, setCreating] = useState(false);
  const base = `/panel/${business.slug}/inventario/conteos/`;
  const open = counts.data?.find((count) => count.status === 'in_progress');

  return (
    <RequirePermission anyOf={['stock.count', 'stock.count_apply']}>
      <InventoryLayout description={branch ? t('description', { branch: branch.name }) : undefined}>
        {!branch ? (
          <EmptyState icon={<MapPin className="size-7" />} title={t('noBranchTitle')} message={t('noBranchMessage')} />
        ) : (
          <>
            <div className="mb-4 flex flex-wrap items-center gap-3">
              {open ? (
                <Link
                  href={`${base}${open.id}/`}
                  className="flex flex-1 items-center gap-3 rounded-2xl bg-warning-surface px-4 py-3 text-[15px] font-semibold text-warning-text"
                >
                  <ClipboardCheck className="size-5 shrink-0" />
                  {t('inProgress', { number: open.number, counted: open.counted, lines: open.lines })}
                </Link>
              ) : (
                <p className="flex-1 text-[15px] text-secondary">{t('hint')}</p>
              )}
              {can('stock.count') && (
                <Button size="sm" disabled={Boolean(open)} title={open ? t('oneAtATime') : undefined} onClick={() => setCreating(true)}>
                  <Plus className="size-4" />
                  {t('new')}
                </Button>
              )}
            </div>
            {counts.isPending ? (
              <PageSkeleton blocks={2} />
            ) : counts.isError ? (
              <LoadError error={counts.error} onRetry={() => counts.refetch()} />
            ) : counts.data.length === 0 ? (
              <EmptyState icon={<ClipboardCheck className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
            ) : (
              <Table>
                <TableHead>
                  <tr>
                    <TableHeaderCell>{t('columns.number')}</TableHeaderCell>
                    <TableHeaderCell>{t('columns.scope')}</TableHeaderCell>
                    <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
                    <TableHeaderCell className="hidden md:table-cell">{t('columns.progress')}</TableHeaderCell>
                    <TableHeaderCell className="hidden lg:table-cell">{t('columns.date')}</TableHeaderCell>
                  </tr>
                </TableHead>
                <TableBody>
                  {counts.data.map((count) => (
                    <TableRow key={count.id}>
                      <TableCell>
                        <Link href={`${base}${count.id}/`} className="font-bold hover:underline">
                          {count.number}
                        </Link>
                      </TableCell>
                      <TableCell>{count.categoryName ?? t('allProducts')}</TableCell>
                      <TableCell>
                        <StatusPill tone={countTones[count.status]} dot className="whitespace-nowrap">
                          {statuses(count.status)}
                        </StatusPill>
                      </TableCell>
                      <TableCell className="hidden text-[13px] md:table-cell">
                        {t('progress', { counted: count.counted, lines: count.lines, differences: count.withDifference })}
                      </TableCell>
                      <TableCell className="hidden text-[13px] whitespace-nowrap text-secondary lg:table-cell">
                        {`${count.createdBy} · ${dateTime(count.appliedAt ?? count.createdAt)}`}
                      </TableCell>
                    </TableRow>
                  ))}
                </TableBody>
              </Table>
            )}
          </>
        )}
      </InventoryLayout>
      {creating && <NewCountDialog onClose={() => setCreating(false)} />}
    </RequirePermission>
  );
}

/** INV-R10: choose what to count; the expected stock is frozen when it starts. */
function NewCountDialog({ onClose }: { onClose: () => void }) {
  const t = useTranslations('panel.inventory.counts.form');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const router = useRouter();
  const { business } = useActiveBusiness();
  const categories = useCategories();
  const { create } = useCountMutations();
  const [categoryId, setCategoryId] = useState('');
  const [note, setNote] = useState('');
  const [idempotencyKey, setIdempotencyKey] = useState(() => uuidv7());

  async function submit(event: FormEvent) {
    event.preventDefault();
    try {
      const count = await create.mutateAsync({
        input: { ...(categoryId ? { categoryId } : {}), ...(note.trim() ? { note: note.trim() } : {}) },
        idempotencyKey,
      });
      toast.success(t('created', { number: count.number, lines: count.lines.length }));
      router.push(`/panel/${business.slug}/inventario/conteos/${count.id}/`);
    } catch (error) {
      if (!isApiError(error) || error.status < 500) setIdempotencyKey(uuidv7());
      toast.error(errorText(error));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !create.isPending && onClose()} title={t('title')} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <p className="text-[15px] text-secondary">{t('hint')}</p>
        <Field htmlFor="count-scope" label={t('scope')} hint={t('scopeHint')}>
          <Select id="count-scope" value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
            <option value="">{t('allProducts')}</option>
            {categories.data?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="count-note" label={t('note')} hint={t('noteHint')}>
          <Textarea id="count-note" rows={2} maxLength={300} value={note} onChange={(event) => setNote(event.target.value)} />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={create.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={create.isPending}>
            {t('submit')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
