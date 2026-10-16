'use client';

import {
  buttonClasses,
  Chip,
  EmptyState,
  Select,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { ArrowRight, Plus, Truck } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useListParams } from '@/panel/shared/use-list-params';
import { type StockTransfer, type TransferStatus, transferUnits } from '../domain/stock';
import { InventoryLayout } from './inventory-layout';
import { useTransfers } from './use-inventory';

const STATUSES: readonly TransferStatus[] = ['draft', 'sent', 'received', 'cancelled'];
export const transferTones: Record<TransferStatus, 'neutral' | 'warning' | 'success' | 'error'> = {
  draft: 'neutral',
  sent: 'warning',
  received: 'success',
  cancelled: 'error',
};

/** Branch id → name of every branch of the business (transfers may involve one the member does not use). */
export function useBranchNames(): (id: string) => string {
  const branches = useBranches();
  const { branches: own } = useActiveBusiness();
  return (id: string) =>
    branches.data?.find((branch) => branch.id === id)?.name ?? own.find((branch) => branch.id === id)?.name ?? id;
}

/** Inventario → Transferencias (N3): incoming and outgoing transfers of the active branch. */
export function TransfersView() {
  const t = useTranslations('panel.inventory.transfers');
  const { business, branch, can } = useActiveBusiness();
  const params = useListParams();
  const direction = params.get('direccion') === 'entrantes' ? 'in' : params.get('direccion') === 'salientes' ? 'out' : undefined;
  const status = STATUSES.find((candidate) => candidate === params.get('estado'));
  const transfers = useTransfers({ direction, status });
  const pending = useTransfers({ direction: 'in', status: 'sent' });
  const branchName = useBranchNames();
  const dateTime = useDateTime();
  const waiting = can('stock.transfer_receive') ? (pending.data?.length ?? 0) : 0;

  return (
    <RequirePermission anyOf={['stock.movements_view', 'stock.transfer_send', 'stock.transfer_receive']}>
      <InventoryLayout description={branch ? t('description', { branch: branch.name }) : undefined}>
        {waiting > 0 && !(direction === 'in' && status === 'sent') && (
          <button
            type="button"
            onClick={() => params.setFilters({ direccion: 'entrantes', estado: 'sent' })}
            className="mb-4 flex w-full items-center gap-3 rounded-2xl bg-warning-surface px-4 py-3 text-left text-[15px] font-semibold text-warning-text"
          >
            <Truck className="size-5 shrink-0" />
            {t('waiting', { count: waiting })}
          </button>
        )}
        <div className="mb-4 flex flex-wrap items-center gap-3">
          <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('direction')}>
            {([undefined, 'in', 'out'] as const).map((value) => (
              <Chip
                key={value ?? 'all'}
                className="h-9 text-sm"
                selected={direction === value}
                onClick={() =>
                  params.setFilters({ direccion: value === 'in' ? 'entrantes' : value === 'out' ? 'salientes' : undefined })
                }
              >
                {t(`directions.${value ?? 'all'}`)}
              </Chip>
            ))}
          </div>
          <Select
            aria-label={t('status')}
            value={status ?? ''}
            onChange={(event) => params.setFilters({ estado: event.target.value || undefined })}
            className="w-48"
          >
            <option value="">{t('allStatuses')}</option>
            {STATUSES.map((candidate) => (
              <option key={candidate} value={candidate}>
                {t(`statuses.${candidate}`)}
              </option>
            ))}
          </Select>
          <div className="flex-1" />
          {can('stock.transfer_send') && (
            <Link href={`/panel/${business.slug}/inventario/transferencias/nueva/`} className={buttonClasses('primary', 'sm')}>
              <Plus className="size-4" />
              {t('new')}
            </Link>
          )}
        </div>

        {transfers.isPending ? (
          <PageSkeleton blocks={2} />
        ) : transfers.isError ? (
          <LoadError error={transfers.error} onRetry={() => transfers.refetch()} />
        ) : transfers.data.length === 0 ? (
          <EmptyState
            icon={<Truck className="size-7" />}
            title={direction || status ? t('emptyFiltered') : t('emptyTitle')}
            message={direction || status ? '' : t('emptyMessage')}
          />
        ) : (
          <Table aria-busy={transfers.isFetching}>
            <TableHead>
              <tr>
                <TableHeaderCell>{t('columns.number')}</TableHeaderCell>
                <TableHeaderCell>{t('columns.route')}</TableHeaderCell>
                <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
                <TableHeaderCell className="text-right">{t('columns.units')}</TableHeaderCell>
                <TableHeaderCell className="hidden md:table-cell">{t('columns.date')}</TableHeaderCell>
              </tr>
            </TableHead>
            <TableBody>
              {transfers.data.map((transfer) => (
                <TransferRow
                  key={transfer.id}
                  transfer={transfer}
                  href={`/panel/${business.slug}/inventario/transferencias/${transfer.id}/`}
                  from={branchName(transfer.fromBranchId)}
                  to={branchName(transfer.toBranchId)}
                  date={dateTime(transfer.sentAt ?? transfer.createdAt)}
                />
              ))}
            </TableBody>
          </Table>
        )}
      </InventoryLayout>
    </RequirePermission>
  );
}

function TransferRow({
  transfer,
  href,
  from,
  to,
  date,
}: {
  transfer: StockTransfer;
  href: string;
  from: string;
  to: string;
  date: string;
}) {
  const t = useTranslations('panel.inventory.transfers');
  const units = transferUnits(transfer);
  return (
    <TableRow>
      <TableCell>
        <Link href={href} className="font-bold hover:underline">
          {transfer.number}
        </Link>
      </TableCell>
      <TableCell>
        <span className="inline-flex flex-wrap items-center gap-1.5">
          {from}
          <ArrowRight aria-label={t('to')} className="size-4 text-secondary" />
          {to}
        </span>
      </TableCell>
      <TableCell>
        <StatusPill tone={transferTones[transfer.status]} dot className="whitespace-nowrap">
          {t(`statuses.${transfer.status}`)}
        </StatusPill>
      </TableCell>
      <TableCell className="text-right tabular-nums whitespace-nowrap">
        {transfer.status === 'received' ? t('unitsReceived', units) : t('unitsSent', { count: units.sent })}
      </TableCell>
      <TableCell className="hidden text-[13px] whitespace-nowrap text-secondary md:table-cell">{date}</TableCell>
    </TableRow>
  );
}
