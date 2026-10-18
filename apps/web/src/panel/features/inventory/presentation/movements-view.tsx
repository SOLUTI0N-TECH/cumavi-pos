'use client';

import {
  Button,
  cn,
  EmptyState,
  formatMoney,
  Input,
  Select,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Download, History, X } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useListParams } from '@/panel/shared/use-list-params';
import { movementsCsv } from '../domain/export';
import { MOVEMENT_TYPES, type MovementQuery, type MovementType, type StockMovement } from '../domain/stock';
import { InventoryLayout } from './inventory-layout';
import { useInventoryRepository, useMovements } from './use-inventory';

const PAGE_SIZE = 30;
const MAX_EXPORT = 2000;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const tones: Record<MovementType, 'success' | 'warning' | 'error' | 'neutral' | 'info'> = {
  initial: 'neutral',
  purchase: 'success',
  adjustment: 'warning',
  sale: 'info',
  cancellation: 'neutral',
  return: 'neutral',
  transfer_out: 'info',
  transfer_in: 'success',
};

/** Inventario → Movimientos (N3): the ledger of the active branch with filters and CSV. */
export function MovementsView() {
  const t = useTranslations('panel.inventory.movements');
  const { branch } = useActiveBusiness();
  const params = useListParams();
  const type = MOVEMENT_TYPES.find((candidate) => candidate === params.get('tipo'));
  const from = params.get('desde');
  const to = params.get('hasta');
  const variantId = params.get('variante');
  const productId = params.get('producto');
  const query: Omit<MovementQuery, 'cursor'> = {
    productId,
    variantId,
    type,
    from: from && DATE_PATTERN.test(from) ? from : undefined,
    to: to && DATE_PATTERN.test(to) ? to : undefined,
    limit: PAGE_SIZE,
  };
  const movements = useMovements(query);
  const items = movements.data?.pages.flatMap((page) => page.items) ?? [];
  const filtered = Boolean(query.type || query.from || query.to || query.variantId || query.productId);

  return (
    <RequirePermission anyOf={['stock.movements_view']}>
      <InventoryLayout description={branch ? t('description', { branch: branch.name }) : undefined}>
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <label className="flex flex-col gap-1.5 md:w-56">
            <span className="text-sm font-semibold">{t('type')}</span>
            <Select
              value={type ?? ''}
              onChange={(event) => params.setFilters({ tipo: event.target.value || undefined })}
            >
              <option value="">{t('allTypes')}</option>
              {MOVEMENT_TYPES.map((candidate) => (
                <option key={candidate} value={candidate}>
                  {t(`types.${candidate}`)}
                </option>
              ))}
            </Select>
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t('from')}</span>
            <Input
              type="date"
              value={query.from ?? ''}
              max={query.to}
              onChange={(event) => params.setFilters({ desde: event.target.value || undefined })}
            />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t('to')}</span>
            <Input
              type="date"
              value={query.to ?? ''}
              min={query.from}
              onChange={(event) => params.setFilters({ hasta: event.target.value || undefined })}
            />
          </label>
          <div className="flex-1" />
          <ExportButton query={query} />
        </div>
        {(variantId || productId) && (
          <div className="mb-4 flex">
            <StatusPill tone="info" className="gap-2 pr-1.5">
              {t('onlyVariant', { name: params.get('etiqueta') ?? variantId ?? productId ?? '' })}
              <button
                type="button"
                aria-label={t('clearVariant')}
                onClick={() => params.setFilters({ variante: undefined, producto: undefined, etiqueta: undefined })}
                className="flex size-5 items-center justify-center rounded-full hover:bg-white/60"
              >
                <X className="size-3.5" />
              </button>
            </StatusPill>
          </div>
        )}

        {movements.isPending ? (
          <PageSkeleton blocks={2} />
        ) : movements.isError ? (
          <LoadError error={movements.error} onRetry={() => movements.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<History className="size-7" />}
            title={filtered ? t('emptyFiltered') : t('emptyTitle')}
            message={filtered ? '' : t('emptyMessage')}
          />
        ) : (
          <>
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('columns.date')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.product')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.type')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.delta')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.after')}</TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">{t('columns.detail')}</TableHeaderCell>
                  <TableHeaderCell className="hidden md:table-cell">{t('columns.user')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((movement) => (
                  <MovementRow key={movement.id} movement={movement} />
                ))}
              </TableBody>
            </Table>
            {movements.hasNextPage && (
              <div className="flex justify-center pt-4">
                <Button variant="secondary" loading={movements.isFetchingNextPage} onClick={() => movements.fetchNextPage()}>
                  {t('more')}
                </Button>
              </div>
            )}
          </>
        )}
      </InventoryLayout>
    </RequirePermission>
  );
}

/** Texts of a movement; the cost only with product.view_cost (PRO-R12). */
function useMovementTexts() {
  const t = useTranslations('panel.inventory.movements');
  const dateTime = useDateTime();
  const { can } = useActiveBusiness();
  const withCost = can('product.view_cost');
  return {
    type: (movement: StockMovement) => t(`types.${movement.type}`),
    detail: (movement: StockMovement, { withSource = true }: { withSource?: boolean } = {}) =>
      [
        movement.reason ? t(`reasons.${movement.reason}`) : null,
        withSource ? movement.sourceNumber : null,
        movement.supplierName ? t('supplier', { name: movement.supplierName }) : null,
        withCost && movement.unitCost !== null && movement.unitCost !== undefined
          ? t('unitCost', { amount: formatMoney(movement.unitCost) })
          : null,
        movement.note,
      ]
        .filter(Boolean)
        .join(' · '),
    date: (iso: string) => dateTime(iso),
  };
}

function MovementRow({ movement }: { movement: StockMovement }) {
  const t = useTranslations('panel.inventory.movements');
  const { business } = useActiveBusiness();
  const texts = useMovementTexts();
  // Transfers, purchase orders and counts open their document; sales show only their number.
  const sourcePath =
    !movement.sourceId
      ? null
      : movement.type === 'transfer_in' || movement.type === 'transfer_out'
        ? `inventario/transferencias/${movement.sourceId}/`
        : movement.type === 'purchase'
          ? `compras/${movement.sourceId}/`
          : movement.type === 'adjustment'
            ? `inventario/conteos/${movement.sourceId}/`
            : null;
  const linked = Boolean(sourcePath);
  const detail = texts.detail(movement, { withSource: !linked });

  return (
    <TableRow>
      <TableCell className="text-[13px] whitespace-nowrap text-secondary">{texts.date(movement.createdAt)}</TableCell>
      <TableCell>
        <Link href={`/panel/${business.slug}/productos/${movement.productId}/`} className="hover:underline">
          <span className="block font-semibold">{movement.productName}</span>
          {movement.variantLabel && <span className="block text-[13px] text-secondary">{movement.variantLabel}</span>}
        </Link>
      </TableCell>
      <TableCell>
        <StatusPill tone={tones[movement.type]} className="whitespace-nowrap">
          {t(`types.${movement.type}`)}
        </StatusPill>
      </TableCell>
      <TableCell
        className={cn(
          'text-right font-bold tabular-nums',
          movement.delta > 0 ? 'text-success-text' : 'text-error-text',
        )}
      >
        {movement.delta > 0 ? `+${movement.delta}` : `−${Math.abs(movement.delta)}`}
      </TableCell>
      <TableCell className="text-right tabular-nums">{movement.stockAfter}</TableCell>
      <TableCell className="hidden max-w-72 text-[13px] text-secondary lg:table-cell">
        {linked && (
          <Link
            href={`/panel/${business.slug}/${sourcePath}`}
            className="font-semibold text-primary hover:underline"
          >
            {movement.sourceNumber}
          </Link>
        )}
        {linked && detail ? ` · ${detail}` : detail}
      </TableCell>
      <TableCell className="hidden text-[13px] whitespace-nowrap md:table-cell">{movement.userName}</TableCell>
    </TableRow>
  );
}

function ExportButton({ query }: { query: Omit<MovementQuery, 'cursor'> }) {
  const t = useTranslations('panel.inventory.movements');
  const errorText = useErrorText();
  const texts = useMovementTexts();
  const { business, branch } = useActiveBusiness();
  const { repository } = useInventoryRepository();
  const [busy, setBusy] = useState(false);

  async function exportCsv() {
    setBusy(true);
    try {
      const items: StockMovement[] = [];
      let cursor: string | undefined;
      do {
        const page = await repository.listMovements({ ...query, limit: 200, cursor });
        items.push(...page.items);
        cursor = page.nextCursor ?? undefined;
      } while (cursor && items.length < MAX_EXPORT);
      const csv = movementsCsv(items, {
        columns: {
          date: t('columns.date'),
          product: t('columns.product'),
          variant: t('columns.variant'),
          type: t('columns.type'),
          delta: t('columns.delta'),
          after: t('columns.after'),
          detail: t('columns.detail'),
          user: t('columns.user'),
        },
        ...texts,
      });
      const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
      const link = document.createElement('a');
      link.href = url;
      link.download = `movimientos-${business.slug}-${branch?.code ?? ''}-${new Date().toISOString().slice(0, 10)}.csv`;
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
    <Button variant="secondary" size="sm" loading={busy} onClick={exportCsv} className="self-start md:self-end">
      <Download className="size-4" />
      {t('export')}
    </Button>
  );
}
