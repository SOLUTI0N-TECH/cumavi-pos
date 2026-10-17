'use client';

import {
  Button,
  EmptyState,
  formatMoney,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { Undo2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { SalesLayout } from './sales-view';
import { useReturns } from './use-sales';

/** Ventas → Devoluciones (N5): returns of the active branch, newest first. Returns are made in the POS. */
export function ReturnsView() {
  const t = useTranslations('panel.sales.returns');
  const { business, branch } = useActiveBusiness();
  const dateTime = useDateTime();
  const returns = useReturns({ limit: 30 });
  const items = returns.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <RequirePermission anyOf={['sale.view_all']}>
      <SalesLayout description={branch ? t('description', { branch: branch.name }) : undefined}>
        {returns.isPending ? (
          <PageSkeleton blocks={2} />
        ) : returns.isError ? (
          <LoadError error={returns.error} onRetry={() => returns.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState icon={<Undo2 className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
        ) : (
          <>
            <Table>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('columns.date')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.sale')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.products')}</TableHeaderCell>
                  <TableHeaderCell className="hidden md:table-cell">{t('columns.reason')}</TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">{t('columns.user')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.refund')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((item) => (
                  <TableRow key={item.id}>
                    <TableCell className="text-[13px] whitespace-nowrap">{dateTime(item.createdAt)}</TableCell>
                    <TableCell>
                      <Link href={`/panel/${business.slug}/ventas/${item.saleId}/`} className="font-bold hover:underline">
                        {item.saleNumber}
                      </Link>
                    </TableCell>
                    <TableCell className="text-[13px]">
                      {item.lines.map((line) => (
                        <span key={line.saleLineId} className="block">
                          {line.quantity} × {line.productName}
                          {line.variantLabel && <span className="text-secondary"> · {line.variantLabel}</span>}
                          {!line.restock && <span className="text-warning-text"> · {t('notRestocked')}</span>}
                        </span>
                      ))}
                    </TableCell>
                    <TableCell className="hidden text-[13px] text-secondary md:table-cell">{item.reason}</TableCell>
                    <TableCell className="hidden text-[13px] lg:table-cell">{item.userName}</TableCell>
                    <TableCell className="text-right whitespace-nowrap">
                      <span className="block font-semibold text-error-text tabular-nums">−{formatMoney(item.refundAmount)}</span>
                      <span className="block text-[12px] text-secondary">{item.refundMethodName}</span>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
            {returns.hasNextPage && (
              <div className="flex justify-center pt-4">
                <Button variant="secondary" loading={returns.isFetchingNextPage} onClick={() => returns.fetchNextPage()}>
                  {t('more')}
                </Button>
              </div>
            )}
          </>
        )}
      </SalesLayout>
    </RequirePermission>
  );
}
