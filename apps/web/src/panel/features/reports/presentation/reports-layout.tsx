'use client';

import { Chip, Input, PageHeader, Select } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import type { Permission } from '@/panel/features/session/domain/permission-catalog';
import { RequirePermission } from '@/panel/shared/list-states';
import { SectionTabs } from '@/panel/shared/section-tabs';
import { GROUP_BYS, RANGE_PRESETS } from '../domain/report';
import { useReportFilters } from './use-reports';

export type ReportTab = 'sales' | 'products' | 'margin' | 'cash' | 'inventory' | 'payables';

/** Tabs of Reportes and their permission (REP-R3: money that shows costs needs report.financial). */
export const REPORT_TABS: readonly { key: ReportTab; path: string; permission: Permission }[] = [
  { key: 'sales', path: '', permission: 'report.sales' },
  { key: 'products', path: 'productos/', permission: 'report.sales' },
  { key: 'margin', path: 'margen/', permission: 'report.financial' },
  { key: 'cash', path: 'cajas/', permission: 'report.sales' },
  { key: 'inventory', path: 'inventario/', permission: 'report.financial' },
  { key: 'payables', path: 'por-pagar/', permission: 'report.financial' },
];

/** Header, tabs and filters of a report page (N10). */
export function ReportsLayout({
  tab,
  filters,
  actions,
  children,
}: {
  tab: ReportTab;
  /** Which filters the report uses. */
  filters: { range?: boolean; branch?: boolean; groupBy?: boolean };
  actions?: ReactNode;
  children: ReactNode;
}) {
  const t = useTranslations('panel.reports');
  const { business, can } = useActiveBusiness();
  const { search } = useReportFilters();
  const base = `/panel/${business.slug}/reportes/`;
  const tabs = REPORT_TABS.filter((candidate) => can(candidate.permission));
  const permission = REPORT_TABS.find((candidate) => candidate.key === tab)!.permission;

  return (
    <RequirePermission anyOf={[permission]}>
      <PageHeader title={t('title')} description={t(`descriptions.${tab}`)} actions={actions} />
      {tabs.length > 1 && (
        <SectionTabs
          label={t('tabsLabel')}
          tabs={tabs.map((candidate) => ({ key: candidate.key, href: `${base}${candidate.path}${search}`, label: t(`tabs.${candidate.key}`) }))}
        />
      )}
      <ReportFilters {...filters} />
      {children}
    </RequirePermission>
  );
}

function ReportFilters({ range = false, branch = false, groupBy = false }: { range?: boolean; branch?: boolean; groupBy?: boolean }) {
  const t = useTranslations('panel.reports.filters');
  const filters = useReportFilters();
  const branches = useBranches();
  if (!range && !branch && !groupBy) return null;

  return (
    <div className="mb-5 flex flex-col gap-3 rounded-2xl border border-divider bg-surface p-4">
      {range && (
        <div className="flex flex-wrap items-center gap-2">
          <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('range')}>
            {RANGE_PRESETS.map((preset) => (
              <Chip key={preset} className="h-9 text-sm" selected={filters.preset === preset} onClick={() => filters.setPreset(preset)}>
                {t(`presets.${preset}`)}
              </Chip>
            ))}
          </div>
          <div className="flex items-center gap-2">
            <Input
              type="date"
              aria-label={t('from')}
              title={t('from')}
              className="h-9 w-40 text-sm"
              value={filters.query.from}
              max={filters.query.to}
              onChange={(event) => event.target.value && filters.setRange({ from: event.target.value })}
            />
            <span className="text-secondary">–</span>
            <Input
              type="date"
              aria-label={t('to')}
              title={t('to')}
              className="h-9 w-40 text-sm"
              value={filters.query.to}
              min={filters.query.from}
              max={filters.today}
              onChange={(event) => event.target.value && filters.setRange({ to: event.target.value })}
            />
          </div>
        </div>
      )}
      {(branch || groupBy) && (
        <div className="flex flex-wrap items-center gap-3">
          {branch && (branches.data?.length ?? 0) > 1 && (
            <Select
              aria-label={t('branch')}
              value={filters.query.branchId ?? ''}
              onChange={(event) => filters.setBranch(event.target.value || undefined)}
              className="w-56 [&_select]:h-9 [&_select]:text-sm"
            >
              <option value="">{t('allBranches')}</option>
              {branches.data?.map((candidate) => (
                <option key={candidate.id} value={candidate.id}>
                  {candidate.name}
                </option>
              ))}
            </Select>
          )}
          {groupBy && (
            <div className="flex gap-2" role="group" aria-label={t('groupBy')}>
              {GROUP_BYS.map((value) => (
                <Chip key={value} className="h-9 text-sm" selected={filters.groupBy === value} onClick={() => filters.setGroupBy(value)}>
                  {t(`groupBys.${value}`)}
                </Chip>
              ))}
            </div>
          )}
        </div>
      )}
    </div>
  );
}
