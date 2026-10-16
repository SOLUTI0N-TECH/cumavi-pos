'use client';

import {
  Button,
  buttonClasses,
  Chip,
  ConfirmDialog,
  Dialog,
  EmptyState,
  formatMoney,
  PageHeader,
  pageCountOf,
  Pagination,
  SearchField,
  Select,
  StatusPill,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Download, ImageOff, Package, Plus, Tag, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useListParams } from '@/panel/shared/use-list-params';
import type { Category } from '../domain/category';
import { productsCsv } from '../domain/export';
import type { BulkProductPatch, ProductQuery, ProductSummary, StockLevel } from '../domain/product';
import { CatalogTabs } from './catalog-tabs';
import { StockPill } from './stock-pill';
import { useCategories, useFetchAllProducts, useProductMutations, useProducts } from './use-catalog';

const PAGE_SIZE = 20;
const STOCK_FILTERS: Record<string, Exclude<StockLevel, 'ok'>> = { bajo: 'low', agotado: 'out' };
const ONLINE_FILTERS: Record<string, boolean> = { si: true, no: false };

/** Productos (N2): search, filters, bulk changes, CSV and labels. */
export function ProductsView() {
  const t = useTranslations('panel.catalog.products');
  const common = useTranslations('panel.common');
  const { business, branch, can } = useActiveBusiness();
  const params = useListParams();
  const categories = useCategories();
  const query: ProductQuery = {
    q: params.q || undefined,
    categoryId: params.get('categoria'),
    stockLevel: STOCK_FILTERS[params.get('stock') ?? ''],
    showOnline: ONLINE_FILTERS[params.get('tienda') ?? ''],
    includeArchived: params.get('archivados') === '1',
    page: params.page,
    limit: PAGE_SIZE,
  };
  const products = useProducts(query);
  const [selected, setSelected] = useState<Map<string, ProductSummary>>(new Map());
  const showCost = can('product.view_cost');
  const categoryName = useMemo(() => {
    const names = new Map((categories.data ?? []).map((category) => [category.id, category.name]));
    return (id: string) => names.get(id) ?? '—';
  }, [categories.data]);
  const filtered = Boolean(query.q || query.categoryId || query.stockLevel || query.showOnline !== undefined);
  const labelsHref = `/panel/${business.slug}/productos/etiquetas/${
    selected.size ? `?ids=${[...selected.keys()].join(',')}` : ''
  }`;

  function toggle(product: ProductSummary) {
    setSelected((current) => {
      const next = new Map(current);
      if (next.has(product.id)) next.delete(product.id);
      else next.set(product.id, product);
      return next;
    });
  }

  function togglePage(items: ProductSummary[]) {
    setSelected((current) => {
      const next = new Map(current);
      const all = items.every((item) => next.has(item.id));
      for (const item of items) {
        if (all) next.delete(item.id);
        else next.set(item.id, item);
      }
      return next;
    });
  }

  return (
    <RequirePermission anyOf={['product.view']}>
      <PageHeader
        title={t('title')}
        description={products.data ? t('count', { count: products.data.total }) : undefined}
        actions={
          <>
            <ExportButton query={query} categoryName={categoryName} includeCost={showCost} />
            <Link href={labelsHref} className={buttonClasses('secondary', 'sm')}>
              <Tag className="size-4" />
              {t('labels')}
            </Link>
            {can('product.create') && (
              <Link href={`/panel/${business.slug}/productos/nuevo/`} className={buttonClasses('primary', 'sm')}>
                <Plus className="size-4" />
                {t('new')}
              </Link>
            )}
          </>
        }
      />
      <CatalogTabs />

      <div className="mb-4 flex flex-col gap-3">
        <div className="flex flex-col gap-3 md:flex-row">
          <SearchField
            value={params.searchText}
            onValueChange={params.setSearchText}
            label={t('searchLabel')}
            placeholder={t('searchPlaceholder')}
            clearLabel={common('clearSearch')}
            className="md:flex-1"
          />
          <Select
            aria-label={t('filters.category')}
            value={query.categoryId ?? ''}
            onChange={(event) => params.setFilters({ categoria: event.target.value || undefined })}
            className="md:w-56"
          >
            <option value="">{t('filters.allCategories')}</option>
            {categories.data?.map((category) => (
              <option key={category.id} value={category.id}>
                {category.name}
              </option>
            ))}
          </Select>
          <Select
            aria-label={t('filters.online')}
            value={params.get('tienda') ?? ''}
            onChange={(event) => params.setFilters({ tienda: event.target.value || undefined })}
            className="md:w-44"
          >
            <option value="">{t('filters.allOnline')}</option>
            <option value="si">{t('filters.onlineOnly')}</option>
            <option value="no">{t('filters.hidden')}</option>
          </Select>
        </div>
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('filters.stock')}>
            {(['', 'bajo', 'agotado'] as const).map((value) => (
              <Chip
                key={value}
                className="h-9 text-sm"
                selected={(params.get('stock') ?? '') === value}
                onClick={() => params.setFilters({ stock: value || undefined })}
              >
                {value === '' ? t('filters.allStock') : value === 'bajo' ? t('filters.low') : t('filters.out')}
              </Chip>
            ))}
          </div>
          <Switch
            checked={query.includeArchived ?? false}
            onCheckedChange={(checked) => params.setFilters({ archivados: checked ? '1' : undefined })}
            label={t('filters.archived')}
            className="items-center"
          />
        </div>
      </div>

      {selected.size > 0 && (
        <BulkBar
          selected={[...selected.values()]}
          categories={categories.data ?? []}
          labelsHref={labelsHref}
          onClear={() => setSelected(new Map())}
        />
      )}

      {products.isPending ? (
        <PageSkeleton blocks={2} />
      ) : products.isError ? (
        <LoadError error={products.error} onRetry={() => products.refetch()} />
      ) : products.data.items.length === 0 ? (
        <EmptyState
          icon={<Package className="size-7" />}
          title={filtered ? t('emptyFiltered') : t('emptyTitle')}
          message={filtered ? '' : t('emptyMessage')}
        />
      ) : (
        <>
          <Table aria-busy={products.isFetching}>
            <TableHead>
              <tr>
                <TableHeaderCell className="w-12">
                  <input
                    type="checkbox"
                    className="size-4 accent-ink"
                    aria-label={t('selectAll')}
                    checked={products.data.items.every((item) => selected.has(item.id))}
                    onChange={() => togglePage(products.data.items)}
                  />
                </TableHeaderCell>
                <TableHeaderCell>{t('columns.product')}</TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">{t('columns.category')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.price')}</TableHeaderCell>
                {showCost && <TableHeaderCell className="hidden text-right lg:table-cell">{t('columns.cost')}</TableHeaderCell>}
                <TableHeaderCell>{branch ? t('columns.stockIn', { branch: branch.code }) : t('columns.stock')}</TableHeaderCell>
                <TableHeaderCell className="hidden sm:table-cell">{t('columns.online')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {products.data.items.map((product) => (
                <ProductRow
                  key={product.id}
                  product={product}
                  categoryName={categoryName(product.categoryId)}
                  showCost={showCost}
                  checked={selected.has(product.id)}
                  onToggle={() => toggle(product)}
                />
              ))}
            </TableBody>
          </Table>
          <Pagination
            page={params.page}
            pageCount={pageCountOf(products.data.total, PAGE_SIZE)}
            onPageChange={params.setPage}
            summary={common('pageSummary', { page: params.page, pageCount: pageCountOf(products.data.total, PAGE_SIZE) })}
            previousLabel={common('previous')}
            nextLabel={common('next')}
          />
        </>
      )}
    </RequirePermission>
  );
}

function ProductRow({
  product,
  categoryName,
  showCost,
  checked,
  onToggle,
}: {
  product: ProductSummary;
  categoryName: string;
  showCost: boolean;
  checked: boolean;
  onToggle: () => void;
}) {
  const t = useTranslations('panel.catalog.products');
  const { business } = useActiveBusiness();
  const href = `/panel/${business.slug}/productos/${product.id}/`;
  return (
    <TableRow className={product.isActive ? undefined : 'opacity-60'}>
      <TableCell>
        <input
          type="checkbox"
          className="size-4 accent-ink"
          aria-label={t('selectRow', { name: product.name })}
          checked={checked}
          onChange={onToggle}
        />
      </TableCell>
      <TableCell>
        <Link href={href} className="flex items-center gap-3 hover:underline">
          <ProductThumb url={product.imageUrl} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{product.name}</span>
            <span className="truncate text-[13px] text-secondary">
              {[product.sku, t('variantsCount', { count: product.hasVariants ? product.variantCount : 0 })]
                .filter(Boolean)
                .join(' · ')}
            </span>
          </span>
        </Link>
      </TableCell>
      <TableCell className="hidden text-secondary md:table-cell">{categoryName}</TableCell>
      <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">
        {formatMoney(product.salePrice)}
      </TableCell>
      {showCost && (
        <TableCell className="hidden text-right whitespace-nowrap text-secondary tabular-nums lg:table-cell">
          {product.costPrice === null || product.costPrice === undefined ? '—' : formatMoney(product.costPrice)}
        </TableCell>
      )}
      <TableCell>
        <StockPill level={product.stockLevel} stock={product.stock} />
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        {!product.isActive ? (
          <StatusPill tone="neutral">{t('archived')}</StatusPill>
        ) : product.showOnline ? (
          <StatusPill tone="success">{t('online')}</StatusPill>
        ) : (
          <StatusPill tone="neutral">{t('hidden')}</StatusPill>
        )}
      </TableCell>
    </TableRow>
  );
}

export function ProductThumb({ url, className }: { url: string | null; className?: string }) {
  return url ? (
    // Product photos come from the API's storage; no resizing service in front of it yet.
    // eslint-disable-next-line @next/next/no-img-element
    <img src={url} alt="" className={className ?? 'size-11 shrink-0 rounded-lg border border-divider object-cover'} />
  ) : (
    <span
      className={
        className ??
        'flex size-11 shrink-0 items-center justify-center rounded-lg border border-divider bg-background text-placeholder'
      }
    >
      <ImageOff className="size-4" />
    </span>
  );
}

function BulkBar({
  selected,
  categories,
  labelsHref,
  onClear,
}: {
  selected: ProductSummary[];
  categories: Category[];
  labelsHref: string;
  onClear: () => void;
}) {
  const t = useTranslations('panel.catalog.products');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { can } = useActiveBusiness();
  const { bulkUpdate } = useProductMutations();
  const [dialog, setDialog] = useState<'category' | 'archive' | null>(null);
  const ids = selected.map((product) => product.id);
  const allArchived = selected.every((product) => !product.isActive);

  async function apply(patch: BulkProductPatch) {
    try {
      await bulkUpdate.mutateAsync({ ids, patch });
      toast.success(t('bulk.done', { count: ids.length }));
      onClear();
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <div className="sticky top-20 z-30 mb-4 flex flex-wrap items-center gap-2 rounded-2xl border border-ink bg-surface p-3 shadow-sm">
      <span className="px-2 text-[15px] font-semibold">{t('selected', { count: selected.length })}</span>
      <div className="flex flex-1 flex-wrap gap-2">
        {can('product.update') && (
          <>
            <Button size="sm" variant="secondary" onClick={() => setDialog('category')}>
              {t('bulk.category')}
            </Button>
            <Button size="sm" variant="secondary" loading={bulkUpdate.isPending} onClick={() => apply({ showOnline: true })}>
              {t('bulk.showOnline')}
            </Button>
            <Button size="sm" variant="secondary" loading={bulkUpdate.isPending} onClick={() => apply({ showOnline: false })}>
              {t('bulk.hideOnline')}
            </Button>
          </>
        )}
        {can('product.archive') &&
          (allArchived ? (
            <Button size="sm" variant="secondary" loading={bulkUpdate.isPending} onClick={() => apply({ isActive: true })}>
              {t('bulk.restore')}
            </Button>
          ) : (
            <Button size="sm" variant="secondary" onClick={() => setDialog('archive')}>
              {t('bulk.archive')}
            </Button>
          ))}
        <Link href={labelsHref} className={buttonClasses('secondary', 'sm')}>
          <Tag className="size-4" />
          {t('labels')}
        </Link>
      </div>
      <Button size="sm" variant="ghost" onClick={onClear} aria-label={t('clearSelection')}>
        <X className="size-4" />
        <span className="hidden sm:inline">{t('clearSelection')}</span>
      </Button>
      <ConfirmDialog
        open={dialog === 'archive'}
        onOpenChange={(open) => !open && setDialog(null)}
        title={t('bulk.archiveTitle', { count: ids.length })}
        message={t('bulk.archiveMessage')}
        confirmLabel={t('bulk.archive')}
        cancelLabel={common('cancel')}
        closeLabel={common('close')}
        tone="danger"
        errorText={errorText}
        onConfirm={async () => {
          await bulkUpdate.mutateAsync({ ids, patch: { isActive: false } });
          toast.success(t('bulk.done', { count: ids.length }));
          onClear();
        }}
      />
      {dialog === 'category' && (
        <BulkCategoryDialog
          count={ids.length}
          categories={categories}
          onClose={() => setDialog(null)}
          onApply={async (categoryId) => {
            await bulkUpdate.mutateAsync({ ids, patch: { categoryId } });
            toast.success(t('bulk.done', { count: ids.length }));
            onClear();
          }}
        />
      )}
    </div>
  );
}

function BulkCategoryDialog({
  count,
  categories,
  onClose,
  onApply,
}: {
  count: number;
  categories: Category[];
  onClose: () => void;
  onApply: (categoryId: string) => Promise<void>;
}) {
  const t = useTranslations('panel.catalog.products');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const [categoryId, setCategoryId] = useState(categories[0]?.id ?? '');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function apply() {
    setBusy(true);
    setError(null);
    try {
      await onApply(categoryId);
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !busy && onClose()}
      title={t('bulk.categoryTitle', { count })}
      closeLabel={common('close')}
    >
      <Select aria-label={t('filters.category')} value={categoryId} onChange={(event) => setCategoryId(event.target.value)}>
        {categories.map((category) => (
          <option key={category.id} value={category.id}>
            {category.name}
          </option>
        ))}
      </Select>
      {error && (
        <p role="alert" className="rounded-xl bg-error-surface px-4 py-3 text-[15px] text-error-text">
          {error}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        <Button variant="ghost" onClick={onClose} disabled={busy}>
          {common('cancel')}
        </Button>
        <Button loading={busy} disabled={!categoryId} onClick={apply}>
          {t('bulk.categoryApply')}
        </Button>
      </div>
    </Dialog>
  );
}

function ExportButton({
  query,
  categoryName,
  includeCost,
}: {
  query: ProductQuery;
  categoryName: (id: string) => string;
  includeCost: boolean;
}) {
  const t = useTranslations('panel.catalog.products');
  const errorText = useErrorText();
  const { business } = useActiveBusiness();
  const fetchAll = useFetchAllProducts();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    setBusy(true);
    try {
      const items = await fetchAll({ ...query, page: undefined, limit: undefined });
      const csv = productsCsv(
        items,
        categoryName,
        {
          name: t('csv.name'),
          category: t('csv.category'),
          sku: t('csv.sku'),
          barcode: t('csv.barcode'),
          price: t('csv.price'),
          cost: t('csv.cost'),
          stock: t('csv.stock'),
          online: t('csv.online'),
          status: t('csv.status'),
          yes: t('csv.yes'),
          no: t('csv.no'),
          active: t('csv.active'),
          archived: t('csv.archived'),
        },
        { includeCost },
      );
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `productos-${business.slug}-${new Date().toISOString().slice(0, 10)}.csv`;
      link.click();
      URL.revokeObjectURL(url);
      toast.success(t('exported'));
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Button size="sm" variant="secondary" loading={busy} onClick={exportCsv}>
      <Download className="size-4" />
      {t('export')}
    </Button>
  );
}
