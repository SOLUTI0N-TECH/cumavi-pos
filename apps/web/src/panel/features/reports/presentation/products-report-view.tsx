'use client';

import {
  cn,
  EmptyState,
  formatMoney,
  SearchField,
  Select,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { PackageSearch } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { normalizeText } from '@/panel/features/catalog/domain/codes';
import { ExportMenu } from '@/panel/shared/export-menu';
import { LoadError, PageSkeleton } from '@/panel/shared/list-states';
import { useListParams } from '@/panel/shared/use-list-params';
import { PRODUCT_SORTS, type ProductReportRow, type ProductSort } from '../domain/report';
import { ReportsLayout } from './reports-layout';
import { useProductsReport, useReportFilters } from './use-reports';

/** Reportes → Productos: best sellers by variant, with the margin for report.financial (REP-R3). */
export function ProductsReportView() {
  const t = useTranslations('panel.reports.products');
  const common = useTranslations('panel.common');
  const { business, can } = useActiveBusiness();
  const params = useListParams();
  const { query } = useReportFilters();
  const financial = can('report.financial');
  const sorts = PRODUCT_SORTS.filter((sort) => sort !== 'margin' || financial);
  const sort: ProductSort = sorts.find((candidate) => candidate === params.get('orden')) ?? 'units';
  const report = useProductsReport(query, sort);
  const needle = normalizeText(params.q);
  const all = report.data ?? [];
  const totalNet = all.reduce((sum, row) => sum + Math.round(row.net * 100), 0) / 100;
  const rows = all.filter(
    (row) => !needle || [row.productName, row.variantLabel, row.sku, row.categoryName].some((value) => value && normalizeText(value).includes(needle)),
  );

  const sheets = () => [
    {
      name: t('title'),
      columns: [
        { header: t('columns.rank') },
        { header: t('columns.product') },
        { header: t('columns.variant') },
        { header: t('columns.sku') },
        { header: t('columns.category') },
        { header: t('columns.units'), kind: 'number' as const },
        { header: t('columns.net'), kind: 'money' as const },
        { header: t('columns.share'), kind: 'percent' as const },
        ...(financial
          ? [
              { header: t('columns.cost'), kind: 'money' as const },
              { header: t('columns.margin'), kind: 'money' as const },
            ]
          : []),
      ],
      rows: all.map((row, index) => [
        index + 1,
        row.productName,
        row.variantLabel || null,
        row.sku,
        row.categoryName,
        row.units,
        row.net,
        totalNet > 0 ? row.net / totalNet : null,
        ...(financial ? [row.cost ?? null, row.margin ?? null] : []),
      ]),
    },
  ];

  return (
    <ReportsLayout
      tab="products"
      filters={{ range: true, branch: true }}
      actions={report.data && <ExportMenu fileName="reporte-productos" sheets={sheets} />}
    >
      <div className="mb-4 flex flex-col gap-3 md:flex-row">
        <SearchField
          value={params.searchText}
          onValueChange={params.setSearchText}
          label={t('searchLabel')}
          placeholder={t('searchPlaceholder')}
          clearLabel={common('clearSearch')}
          className="md:flex-1"
        />
        <Select
          aria-label={t('sort')}
          value={sort}
          onChange={(event) => params.setFilters({ orden: event.target.value === 'units' ? undefined : event.target.value })}
          className="md:w-60"
        >
          {sorts.map((candidate) => (
            <option key={candidate} value={candidate}>
              {t(`sorts.${candidate}`)}
            </option>
          ))}
        </Select>
      </div>
      {report.isPending ? (
        <PageSkeleton blocks={2} />
      ) : report.isError ? (
        <LoadError error={report.error} onRetry={() => report.refetch()} />
      ) : rows.length === 0 ? (
        <EmptyState icon={<PackageSearch className="size-7" />} title={needle ? t('emptyFiltered') : t('emptyTitle')} message={needle ? '' : t('emptyMessage')} />
      ) : (
        <Table aria-busy={report.isFetching}>
          <TableHead>
            <tr>
              <TableHeaderCell className="w-12">{t('columns.rank')}</TableHeaderCell>
              <TableHeaderCell>{t('columns.product')}</TableHeaderCell>
              <TableHeaderCell className="hidden md:table-cell">{t('columns.category')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.units')}</TableHeaderCell>
              <TableHeaderCell className="text-right">{t('columns.net')}</TableHeaderCell>
              <TableHeaderCell className="hidden text-right lg:table-cell">{t('columns.share')}</TableHeaderCell>
              {financial && <TableHeaderCell className="hidden text-right sm:table-cell">{t('columns.margin')}</TableHeaderCell>}
            </tr>
          </TableHead>
          <TableBody>
            {rows.map((row) => (
              <ProductRow
                key={row.variantId}
                row={row}
                rank={all.indexOf(row) + 1}
                share={totalNet > 0 ? row.net / totalNet : 0}
                financial={financial}
                href={`/panel/${business.slug}/productos/${row.productId}/`}
              />
            ))}
          </TableBody>
        </Table>
      )}
    </ReportsLayout>
  );
}

function ProductRow({
  row,
  rank,
  share,
  financial,
  href,
}: {
  row: ProductReportRow;
  rank: number;
  share: number;
  financial: boolean;
  href: string;
}) {
  const t = useTranslations('panel.reports.products');
  const rate = row.margin !== null && row.margin !== undefined && row.net > 0 ? row.margin / row.net : null;
  return (
    <TableRow>
      <TableCell className="text-secondary tabular-nums">{rank}</TableCell>
      <TableCell>
        <Link href={href} className="font-semibold hover:underline">
          {row.productName}
        </Link>
        <span className="block text-[13px] text-secondary">{[row.variantLabel, row.sku].filter(Boolean).join(' · ')}</span>
      </TableCell>
      <TableCell className="hidden md:table-cell">{row.categoryName}</TableCell>
      <TableCell className={cn('text-right font-semibold tabular-nums', row.units < 0 && 'text-error-text')}>{row.units}</TableCell>
      <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatMoney(row.net)}</TableCell>
      <TableCell className="hidden text-right text-secondary tabular-nums lg:table-cell">{`${Math.round(share * 1000) / 10}%`}</TableCell>
      {financial && (
        <TableCell className="hidden text-right whitespace-nowrap tabular-nums sm:table-cell">
          {row.margin === null || row.margin === undefined ? (
            <span className="text-[13px] text-secondary" title={t('noCostHint')}>
              {t('noCost')}
            </span>
          ) : (
            <>
              <span className="block font-semibold">{formatMoney(row.margin)}</span>
              {rate !== null && <span className="block text-[12px] text-secondary">{`${Math.round(rate * 1000) / 10}%`}</span>}
            </>
          )}
        </TableCell>
      )}
    </TableRow>
  );
}
