'use client';

import { keepPreviousData, useQuery } from '@tanstack/react-query';
import { useSearchParams } from 'next/navigation';
import { useFormatter, useTranslations } from 'next-intl';
import { useCallback, useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { boliviaToday } from '@/panel/shared/dates';
import { panelKeys } from '@/panel/shared/query-keys';
import { useListParams } from '@/panel/shared/use-list-params';
import { reportsRepository } from '../data';
import {
  GROUP_BYS,
  type GroupBy,
  type ProductSort,
  RANGE_PRESETS,
  type RangePreset,
  rangeOf,
  type ReportQuery,
} from '../domain/report';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const DAY = 24 * 60 * 60 * 1000;

/**
 * Filters shared by every report, kept in the URL so they survive switching
 * tabs: `rango` (a preset) or `desde`/`hasta`, `sucursal` and `agrupar`.
 */
export function useReportFilters() {
  const params = useListParams();
  const search = useSearchParams();
  const today = boliviaToday();
  const from = params.get('desde');
  const to = params.get('hasta');
  const custom = Boolean(from && to && DATE_PATTERN.test(from) && DATE_PATTERN.test(to) && from <= to);
  const preset: RangePreset | null = custom ? null : (RANGE_PRESETS.find((candidate) => candidate === params.get('rango')) ?? '30d');
  const range = custom ? { from: from!, to: to! } : rangeOf(preset!, today);
  const days = Math.round((Date.parse(range.to) - Date.parse(range.from)) / DAY) + 1;
  const groupBy: GroupBy =
    GROUP_BYS.find((candidate) => candidate === params.get('agrupar')) ?? (days > 92 ? 'month' : days > 35 ? 'week' : 'day');
  const branchId = params.get('sucursal');
  const query: ReportQuery = useMemo(() => ({ from: range.from, to: range.to, branchId }), [range.from, range.to, branchId]);

  return {
    query,
    preset,
    groupBy,
    today,
    /** The filters as `?…`, for links between the reports. */
    search: search.toString() ? `?${search.toString()}` : '',
    setPreset: (value: RangePreset) => params.setFilters({ rango: value === '30d' ? undefined : value, desde: undefined, hasta: undefined }),
    setRange: (value: { from?: string; to?: string }) =>
      params.setFilters({ rango: undefined, desde: value.from ?? range.from, hasta: value.to ?? range.to }),
    setBranch: (value: string | undefined) => params.setFilters({ sucursal: value }),
    setGroupBy: (value: GroupBy) => params.setFilters({ agrupar: value }),
  };
}

function useRepository() {
  const { api, business, branches, can } = useActiveBusiness();
  const financial = can('report.financial');
  const branchIds = useMemo(() => branches.map((branch) => branch.id), [branches]);
  return useMemo(
    () => ({ businessId: business.id, financial, repository: reportsRepository(api, business.id, financial, branchIds) }),
    [api, business.id, financial, branchIds],
  );
}

export function useSalesReport(query: ReportQuery, groupBy: GroupBy) {
  const { repository, businessId } = useRepository();
  return useQuery({
    queryKey: panelKeys.report(businessId, 'sales', { ...query, groupBy }),
    queryFn: () => repository.sales(query, groupBy),
    placeholderData: keepPreviousData,
  });
}

export function useProductsReport(query: ReportQuery, sort: ProductSort) {
  const { repository, businessId, financial } = useRepository();
  return useQuery({
    queryKey: panelKeys.report(businessId, 'products', { ...query, sort, financial }),
    queryFn: () => repository.products(query, sort),
    placeholderData: keepPreviousData,
  });
}

export function useMarginReport(query: ReportQuery, groupBy: GroupBy, { enabled = true }: { enabled?: boolean } = {}) {
  const { repository, businessId } = useRepository();
  return useQuery({
    queryKey: panelKeys.report(businessId, 'margin', { ...query, groupBy }),
    queryFn: () => repository.margin(query, groupBy),
    placeholderData: keepPreviousData,
    enabled,
  });
}

export function useCashReport(query: ReportQuery) {
  const { repository, businessId } = useRepository();
  return useQuery({
    queryKey: panelKeys.report(businessId, 'cash', query),
    queryFn: () => repository.cash(query),
    placeholderData: keepPreviousData,
  });
}

export function useInventoryReport(branchId?: string) {
  const { repository, businessId } = useRepository();
  return useQuery({
    queryKey: panelKeys.report(businessId, 'inventory', { branchId }),
    queryFn: () => repository.inventory(branchId),
    placeholderData: keepPreviousData,
  });
}

export function usePayablesReport() {
  const { repository, businessId } = useRepository();
  return useQuery({ queryKey: panelKeys.report(businessId, 'payables', {}), queryFn: () => repository.payables() });
}

/** Chart and table label of a period key: `14 oct`, `sem. del 12 oct`, `oct 2026`. */
export function usePeriodLabel(): (period: string, groupBy: GroupBy, options?: { long?: boolean }) => string {
  const format = useFormatter();
  const t = useTranslations('panel.reports.periods');
  return useCallback(
    (period: string, groupBy: GroupBy, { long = false }: { long?: boolean } = {}) => {
      if (groupBy === 'month') {
        return format.dateTime(new Date(`${period}-15T12:00:00Z`), { month: long ? 'long' : 'short', year: 'numeric', timeZone: 'UTC' });
      }
      const date = format.dateTime(new Date(`${period}T12:00:00Z`), {
        day: 'numeric',
        month: 'short',
        ...(long ? { year: 'numeric' } : {}),
        timeZone: 'UTC',
      });
      return groupBy === 'week' ? t(long ? 'weekLong' : 'week', { date }) : date;
    },
    [format, t],
  );
}
