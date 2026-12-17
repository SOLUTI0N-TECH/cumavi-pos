'use client';

import {
  Button,
  buttonClasses,
  Chip,
  Dialog,
  EmptyState,
  Field,
  Input,
  pageCountOf,
  Pagination,
  SearchField,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { ClipboardList, MapPin, MessageCircle, PackageCheck } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { StockPill } from '@/panel/features/catalog/presentation/stock-pill';
import { whatsappLink } from '@/panel/features/customers/domain/customer';
import { supplierWhatsApp } from '@/panel/features/purchases/domain/supplier';
import { useSuppliers } from '@/panel/features/purchases/presentation/use-purchases';
import { useBusinessSettings } from '@/panel/features/settings/presentation/use-settings';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useListParams } from '@/panel/shared/use-list-params';
import { type StockRow, suggestedQuantity } from '../domain/stock';
import { InventoryLayout } from './inventory-layout';
import { useInventoryMutations, useStock } from './use-inventory';

const PAGE_SIZE = 50;

interface Pick {
  row: StockRow;
  quantity: string;
}

const units = (value: string) => (/^\d+$/.test(value.trim()) ? Number(value.trim()) : 0);
const nameOf = (row: StockRow) => (row.variantLabel ? `${row.productName} · ${row.variantLabel}` : row.productName);

/** Inventario → Reposición (B10): minimum per variant and the list of what to buy. */
export function RestockView() {
  const t = useTranslations('panel.inventory.restock');
  const common = useTranslations('panel.common');
  const router = useRouter();
  const { business, branch, can } = useActiveBusiness();
  const params = useListParams();
  const settings = useBusinessSettings();
  const threshold = settings.data?.lowStockThreshold ?? 5;
  const showAll = params.get('ver') === 'todos';
  const stock = useStock({ q: params.q || undefined, needsRestock: !showAll, page: params.page, limit: PAGE_SIZE });
  const [picks, setPicks] = useState<Map<string, Pick>>(new Map());
  const [sharing, setSharing] = useState(false);
  const rows = stock.data?.items ?? [];
  const pageCount = stock.data ? pageCountOf(stock.data.total, PAGE_SIZE) : 1;
  const selectable = rows.filter((row) => suggestedQuantity(row, threshold) > 0 || picks.has(row.variantId));
  const allPicked = selectable.length > 0 && selectable.every((row) => picks.has(row.variantId));
  const chosen = [...picks.values()].filter((pick) => units(pick.quantity) > 0);
  const total = chosen.reduce((sum, pick) => sum + units(pick.quantity), 0);

  const toggle = (row: StockRow, on: boolean) =>
    setPicks((current) => {
      const next = new Map(current);
      if (on) next.set(row.variantId, { row, quantity: String(suggestedQuantity(row, threshold) || 1) });
      else next.delete(row.variantId);
      return next;
    });

  function createOrder() {
    const lines = chosen.map((pick) => `${pick.row.variantId}:${units(pick.quantity)}`).join(',');
    router.push(`/panel/${business.slug}/compras/nueva/?lineas=${encodeURIComponent(lines)}`);
  }

  return (
    <RequirePermission anyOf={['stock.adjust', 'purchase.create']}>
      <InventoryLayout description={branch ? t('description', { branch: branch.name, threshold }) : undefined}>
        {!branch ? (
          <EmptyState icon={<MapPin className="size-7" />} title={t('noBranchTitle')} message={t('noBranchMessage')} />
        ) : (
          <div className="flex flex-col gap-4 pb-24">
            <div className="flex flex-col gap-3 md:flex-row md:items-center">
              <SearchField
                value={params.searchText}
                onValueChange={params.setSearchText}
                label={t('searchLabel')}
                placeholder={t('searchPlaceholder')}
                clearLabel={common('clearSearch')}
                className="md:flex-1"
              />
              <div className="flex gap-2" role="group" aria-label={t('view')}>
                <Chip className="h-9 text-sm" selected={!showAll} onClick={() => params.setFilters({ ver: undefined })}>
                  {t('views.restock')}
                </Chip>
                <Chip className="h-9 text-sm" selected={showAll} onClick={() => params.setFilters({ ver: 'todos' })}>
                  {t('views.all')}
                </Chip>
              </div>
            </div>
            {stock.isPending ? (
              <PageSkeleton blocks={2} />
            ) : stock.isError ? (
              <LoadError error={stock.error} onRetry={() => stock.refetch()} />
            ) : rows.length === 0 ? (
              <EmptyState
                icon={<PackageCheck className="size-7" />}
                title={params.q ? t('emptyFiltered') : t('emptyTitle')}
                message={params.q ? '' : t('emptyMessage')}
              />
            ) : (
              <>
                <Table aria-busy={stock.isFetching}>
                  <TableHead>
                    <tr>
                      <TableHeaderCell className="w-10">
                        <input
                          type="checkbox"
                          className="size-4 accent-ink"
                          aria-label={t('selectAll')}
                          checked={allPicked}
                          disabled={selectable.length === 0}
                          onChange={(event) => selectable.forEach((row) => toggle(row, event.target.checked))}
                        />
                      </TableHeaderCell>
                      <TableHeaderCell>{t('columns.product')}</TableHeaderCell>
                      <TableHeaderCell className="text-right">{t('columns.stock')}</TableHeaderCell>
                      <TableHeaderCell>{t('columns.minimum')}</TableHeaderCell>
                      <TableHeaderCell>{t('columns.order')}</TableHeaderCell>
                    </tr>
                  </TableHead>
                  <TableBody>
                    {rows.map((row) => (
                      <RestockRow
                        key={row.variantId}
                        row={row}
                        threshold={threshold}
                        pick={picks.get(row.variantId)}
                        canEditMin={can('stock.adjust')}
                        onToggle={(on) => toggle(row, on)}
                        onQuantity={(quantity) =>
                          setPicks((current) => new Map(current).set(row.variantId, { row, quantity }))
                        }
                      />
                    ))}
                  </TableBody>
                </Table>
                <Pagination
                  page={params.page}
                  pageCount={pageCount}
                  onPageChange={params.setPage}
                  summary={common('pageSummary', { page: params.page, pageCount })}
                  previousLabel={common('previous')}
                  nextLabel={common('next')}
                />
              </>
            )}
          </div>
        )}
      </InventoryLayout>

      {chosen.length > 0 && (
        <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64 print:hidden">
          <div className="mx-auto flex max-w-[1280px] flex-wrap items-center justify-end gap-x-4 gap-y-2 px-4 py-3 sm:px-6 lg:px-8">
            <span className="mr-auto text-sm text-secondary">{t('selection', { lines: chosen.length, units: total })}</span>
            <Button variant="ghost" onClick={() => setPicks(new Map())}>
              {t('clear')}
            </Button>
            <Button variant="secondary" onClick={() => setSharing(true)}>
              <MessageCircle className="size-4" />
              {t('whatsapp')}
            </Button>
            {can('purchase.create') && (
              <Button onClick={createOrder}>
                <ClipboardList className="size-4" />
                {t('createOrder')}
              </Button>
            )}
          </div>
        </div>
      )}
      {sharing && <ShareDialog picks={chosen} onClose={() => setSharing(false)} />}
    </RequirePermission>
  );
}

function RestockRow({
  row,
  threshold,
  pick,
  canEditMin,
  onToggle,
  onQuantity,
}: {
  row: StockRow;
  threshold: number;
  pick: Pick | undefined;
  canEditMin: boolean;
  onToggle: (on: boolean) => void;
  onQuantity: (quantity: string) => void;
}) {
  const t = useTranslations('panel.inventory.restock');
  const suggested = suggestedQuantity(row, threshold);
  const name = nameOf(row);
  return (
    <TableRow>
      <TableCell>
        <input
          type="checkbox"
          className="size-4 accent-ink"
          aria-label={t('select', { name })}
          checked={Boolean(pick)}
          onChange={(event) => onToggle(event.target.checked)}
        />
      </TableCell>
      <TableCell>
        <span className="block font-semibold">{row.productName}</span>
        <span className="block text-[13px] text-secondary">{[row.variantLabel, row.sku].filter(Boolean).join(' · ')}</span>
      </TableCell>
      <TableCell className="text-right">
        <StockPill level={row.stockLevel} stock={row.stock} />
      </TableCell>
      <TableCell>
        {canEditMin ? (
          <MinStockInput row={row} threshold={threshold} />
        ) : (
          <span className="tabular-nums">{row.minStock ?? t('thresholdShort', { threshold })}</span>
        )}
      </TableCell>
      <TableCell>
        {pick ? (
          <Input
            className="h-9 w-20 px-3 text-sm"
            inputMode="numeric"
            aria-label={t('quantityOf', { name })}
            value={pick.quantity}
            invalid={units(pick.quantity) === 0}
            onChange={(event) => onQuantity(event.target.value)}
          />
        ) : (
          <span className="text-[13px] text-secondary">{suggested > 0 ? t('suggested', { count: suggested }) : '—'}</span>
        )}
      </TableCell>
    </TableRow>
  );
}

/** Saves on Enter or when leaving the field; empty goes back to the business threshold. */
function MinStockInput({ row, threshold }: { row: StockRow; threshold: number }) {
  const t = useTranslations('panel.inventory.restock');
  const errorText = useErrorText();
  const { setMinStock } = useInventoryMutations();
  const [text, setText] = useState(row.minStock === null ? '' : String(row.minStock));
  const saved = row.minStock === null ? '' : String(row.minStock);

  async function commit() {
    const value = text.trim();
    if (value === saved) return;
    if (value !== '' && !/^\d+$/.test(value)) {
      toast.error(errorText('invalidMinStock'));
      setText(saved);
      return;
    }
    try {
      await setMinStock.mutateAsync({ productId: row.productId, variantId: row.variantId, minStock: value === '' ? null : Number(value) });
      toast.success(value === '' ? t('minRemoved', { name: nameOf(row) }) : t('minSaved', { name: nameOf(row), count: Number(value) }));
    } catch (error) {
      toast.error(errorText(error));
      setText(saved);
    }
  }

  return (
    <Input
      className="h-9 w-20 px-3 text-sm"
      inputMode="numeric"
      placeholder={String(threshold)}
      aria-label={t('minimumOf', { name: nameOf(row) })}
      title={t('minimumHint', { threshold })}
      value={text}
      disabled={setMinStock.isPending}
      onChange={(event) => setText(event.target.value)}
      onBlur={commit}
      onKeyDown={(event) => {
        if (event.key === 'Enter') event.currentTarget.blur();
      }}
    />
  );
}

/** The list for a supplier's WhatsApp, with the supplier's number when it has one. */
function ShareDialog({ picks, onClose }: { picks: Pick[]; onClose: () => void }) {
  const t = useTranslations('panel.inventory.restock.share');
  const common = useTranslations('panel.common');
  const { business, branch, can } = useActiveBusiness();
  const suppliers = useSuppliers({ enabled: can('purchase.view') });
  const [supplierId, setSupplierId] = useState('');
  const withPhone = (suppliers.data ?? []).filter((supplier) => supplierWhatsApp(supplier));
  const supplier = withPhone.find((candidate) => candidate.id === supplierId);
  const text = [
    t('message', { business: business.name, branch: branch?.name ?? '' }),
    ...picks.map((pick) => `• ${units(pick.quantity)} × ${nameOf(pick.row)}${pick.row.sku ? ` (${pick.row.sku})` : ''}`),
    t('thanks'),
  ].join('\n');
  const phone = supplier ? supplierWhatsApp(supplier) : null;
  const href = phone ? whatsappLink(phone, text) : `https://wa.me/?text=${encodeURIComponent(text)}`;

  return (
    <Dialog open onOpenChange={(open) => !open && onClose()} title={t('title')} closeLabel={common('close')}>
      <div className="flex flex-col gap-4">
        {can('purchase.view') && (
          <Field htmlFor="share-supplier" label={t('supplier')} hint={t('supplierHint')}>
            <Select id="share-supplier" value={supplierId} onChange={(event) => setSupplierId(event.target.value)}>
              <option value="">{t('chooseLater')}</option>
              {withPhone.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </Select>
          </Field>
        )}
        <pre className="max-h-60 overflow-y-auto rounded-xl bg-surface-muted p-3 font-sans text-sm whitespace-pre-wrap">{text}</pre>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose}>
            {common('cancel')}
          </Button>
          <a href={href} target="_blank" rel="noopener noreferrer" onClick={onClose} className={buttonClasses('primary')}>
            <MessageCircle className="size-4" />
            {t('open')}
          </a>
        </div>
      </div>
    </Dialog>
  );
}
