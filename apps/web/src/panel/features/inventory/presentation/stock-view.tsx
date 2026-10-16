'use client';

import {
  Chip,
  cn,
  EmptyState,
  pageCountOf,
  Pagination,
  SearchField,
  Select,
  Switch,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Boxes, History } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { ProductThumb } from '@/panel/features/catalog/presentation/products-view';
import { StockPill } from '@/panel/features/catalog/presentation/stock-pill';
import { useCategories } from '@/panel/features/catalog/presentation/use-catalog';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useListParams } from '@/panel/shared/use-list-params';
import type { StockQuery, StockRow } from '../domain/stock';
import { InventoryLayout } from './inventory-layout';
import { useStock } from './use-inventory';

const PAGE_SIZE = 25;
const STOCK_FILTERS = { bajo: 'low', agotado: 'out' } as const;

/** Inventario → Stock (N3): one row per variant, the active branch or every branch. */
export function StockView() {
  const t = useTranslations('panel.inventory.stock');
  const common = useTranslations('panel.common');
  const { branch, branches, can } = useActiveBusiness();
  const params = useListParams();
  const categories = useCategories();
  const canSeeAll = can('stock.view_all_branches') && branches.length > 1;
  const allBranches = canSeeAll && params.get('sucursales') === 'todas';
  const stockFilter = params.get('stock');
  const query: StockQuery = {
    q: params.q || undefined,
    categoryId: params.get('categoria'),
    stockLevel: stockFilter === 'bajo' || stockFilter === 'agotado' ? STOCK_FILTERS[stockFilter] : undefined,
    allBranches,
    page: params.page,
    limit: PAGE_SIZE,
  };
  const stock = useStock(query);
  const filtered = Boolean(query.q || query.categoryId || query.stockLevel);
  const pageCount = stock.data ? pageCountOf(stock.data.total, PAGE_SIZE) : 1;

  return (
    <RequirePermission anyOf={['product.view']}>
      <InventoryLayout description={stock.data ? t('count', { count: stock.data.total }) : undefined}>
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
              aria-label={t('category')}
              value={query.categoryId ?? ''}
              onChange={(event) => params.setFilters({ categoria: event.target.value || undefined })}
              className="md:w-56"
            >
              <option value="">{t('allCategories')}</option>
              {categories.data?.map((category) => (
                <option key={category.id} value={category.id}>
                  {category.name}
                </option>
              ))}
            </Select>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('level')}>
              {(['', 'bajo', 'agotado'] as const).map((value) => (
                <Chip
                  key={value}
                  className="h-9 text-sm"
                  selected={(stockFilter ?? '') === value}
                  onClick={() => params.setFilters({ stock: value || undefined })}
                >
                  {t(`levels.${value || 'all'}`)}
                </Chip>
              ))}
            </div>
            {canSeeAll && (
              <Switch
                className="items-center"
                checked={allBranches}
                onCheckedChange={(checked) => params.setFilters({ sucursales: checked ? 'todas' : undefined })}
                label={t('allBranches')}
              />
            )}
          </div>
        </div>

        {stock.isPending ? (
          <PageSkeleton blocks={2} />
        ) : stock.isError ? (
          <LoadError error={stock.error} onRetry={() => stock.refetch()} />
        ) : stock.data.items.length === 0 ? (
          <EmptyState
            icon={<Boxes className="size-7" />}
            title={filtered ? t('emptyFiltered') : t('emptyTitle')}
            message={filtered ? '' : t('emptyMessage')}
          />
        ) : (
          <>
            <Table aria-busy={stock.isFetching}>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('columns.product')}</TableHeaderCell>
                  <TableHeaderCell className="hidden md:table-cell">{t('columns.code')}</TableHeaderCell>
                  {allBranches ? (
                    <>
                      {branches.map((candidate) => (
                        <TableHeaderCell
                          key={candidate.id}
                          className={cn('text-right', candidate.id === branch?.id && 'text-primary')}
                        >
                          {candidate.name}
                        </TableHeaderCell>
                      ))}
                      <TableHeaderCell className="text-right">{t('columns.total')}</TableHeaderCell>
                    </>
                  ) : (
                    <TableHeaderCell>{branch ? t('columns.stockIn', { branch: branch.name }) : t('columns.stock')}</TableHeaderCell>
                  )}
                  {can('stock.movements_view') && <TableHeaderCell className="w-12" />}
                </tr>
              </TableHead>
              <TableBody>
                {stock.data.items.map((row) => (
                  <StockTableRow key={row.variantId} row={row} allBranches={allBranches} />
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
      </InventoryLayout>
    </RequirePermission>
  );
}

function StockTableRow({ row, allBranches }: { row: StockRow; allBranches: boolean }) {
  const t = useTranslations('panel.inventory.stock');
  const { business, branches, can } = useActiveBusiness();
  const label = row.variantLabel ? `${row.productName} · ${row.variantLabel}` : row.productName;
  const total = branches.reduce((sum, candidate) => sum + (row.stockByBranch?.[candidate.id] ?? 0), 0);

  return (
    <TableRow>
      <TableCell>
        <Link
          href={`/panel/${business.slug}/productos/${row.productId}/`}
          className="flex items-center gap-3 hover:underline"
        >
          <ProductThumb url={row.imageUrl} />
          <span className="flex min-w-0 flex-col">
            <span className="truncate font-semibold">{row.productName}</span>
            {row.variantLabel && <span className="truncate text-[13px] text-secondary">{row.variantLabel}</span>}
          </span>
        </Link>
      </TableCell>
      <TableCell className="hidden text-[13px] text-secondary md:table-cell">
        {[row.sku, row.barcode].filter(Boolean).join(' · ') || '—'}
      </TableCell>
      {allBranches ? (
        <>
          {branches.map((candidate) => {
            const quantity = row.stockByBranch?.[candidate.id] ?? 0;
            return (
              <TableCell
                key={candidate.id}
                className={cn('text-right font-semibold tabular-nums', quantity === 0 && 'text-error-text')}
              >
                {quantity}
              </TableCell>
            );
          })}
          <TableCell className="text-right font-bold tabular-nums">{total}</TableCell>
        </>
      ) : (
        <TableCell>
          <StockPill level={row.stockLevel} stock={row.stock} />
        </TableCell>
      )}
      {can('stock.movements_view') && (
        <TableCell>
          <Link
            href={`/panel/${business.slug}/inventario/movimientos/?variante=${encodeURIComponent(row.variantId)}&etiqueta=${encodeURIComponent(label)}`}
            aria-label={t('history', { name: label })}
            title={t('history', { name: label })}
            className="flex size-9 items-center justify-center rounded-full text-secondary hover:bg-surface-muted hover:text-primary"
          >
            <History className="size-4" />
          </Link>
        </TableCell>
      )}
    </TableRow>
  );
}
