'use client';

import { Button, Chip, EmptyState, formatMoney, Input } from '@cumavi-pos/ui';
import { Ban, Boxes, type LucideIcon, ScrollText, Settings, Truck, Undo2, Users, Wallet } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranches } from '@/panel/features/branches/presentation/use-branches';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useListParams } from '@/panel/shared/use-list-params';
import { AUDIT_GROUPS, type AuditAction, type AuditEntry, type AuditGroup, groupOf } from '../domain/audit';
import { useAuditLog } from './use-audit';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

const ICONS: Record<AuditGroup, LucideIcon> = {
  team: Users,
  sales: Ban,
  inventory: Boxes,
  purchases: Truck,
  cash: Wallet,
  settings: Settings,
};

/** Configuración → Auditoría (N8, proposed BN6): who did each sensitive action, and when. */
export function AuditView() {
  const t = useTranslations('panel.audit');
  const params = useListParams();
  const group = AUDIT_GROUPS.find((candidate) => candidate === params.get('grupo'));
  const from = params.get('desde');
  const to = params.get('hasta');
  const audit = useAuditLog({
    group,
    from: from && DATE_PATTERN.test(from) ? from : undefined,
    to: to && DATE_PATTERN.test(to) ? to : undefined,
    limit: 40,
  });
  const items = audit.data?.pages.flatMap((page) => page.items) ?? [];

  return (
    <RequirePermission anyOf={['audit.view']}>
      <p className="mb-4 max-w-2xl text-[15px] text-secondary">{t('description')}</p>
      <div className="mb-4 flex flex-col gap-3">
        <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('group')}>
          {([undefined, ...AUDIT_GROUPS] as const).map((value) => (
            <Chip
              key={value ?? 'all'}
              className="h-9 text-sm"
              selected={group === value}
              onClick={() => params.setFilters({ grupo: value })}
            >
              {t(`groups.${value ?? 'all'}`)}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-end gap-3">
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t('from')}</span>
            <Input type="date" className="h-9" value={from ?? ''} max={to} onChange={(event) => params.setFilters({ desde: event.target.value || undefined })} />
          </label>
          <label className="flex flex-col gap-1.5">
            <span className="text-sm font-semibold">{t('to')}</span>
            <Input type="date" className="h-9" value={to ?? ''} min={from} onChange={(event) => params.setFilters({ hasta: event.target.value || undefined })} />
          </label>
        </div>
      </div>
      {audit.isPending ? (
        <PageSkeleton blocks={2} />
      ) : audit.isError ? (
        <LoadError error={audit.error} onRetry={() => audit.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon={<ScrollText className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
      ) : (
        <>
          <ol className="flex flex-col divide-y divide-divider-soft rounded-2xl border border-divider bg-surface">
            {items.map((entry) => (
              <AuditRow key={entry.id} entry={entry} />
            ))}
          </ol>
          {audit.hasNextPage && (
            <div className="flex justify-center pt-4">
              <Button variant="secondary" loading={audit.isFetchingNextPage} onClick={() => audit.fetchNextPage()}>
                {t('more')}
              </Button>
            </div>
          )}
        </>
      )}
    </RequirePermission>
  );
}

function AuditRow({ entry }: { entry: AuditEntry }) {
  const t = useTranslations('panel.audit');
  const { business } = useActiveBusiness();
  const dateTime = useDateTime();
  const branches = useBranches();
  const Icon = entry.action === 'sale.returned' ? Undo2 : ICONS[groupOf(entry.action)];
  const branch = entry.branchId ? branches.data?.find((candidate) => candidate.id === entry.branchId)?.name : null;
  const details = [
    entry.amount !== null ? amountText(entry.action, entry.amount) : null,
    entry.quantity !== null ? t('units', { count: entry.quantity }) : null,
    entry.from && entry.to ? `${entry.from} → ${entry.to}` : entry.to,
    entry.note,
  ].filter(Boolean);

  function amountText(action: AuditAction, amount: number): string {
    if (action === 'cash.closed_with_difference') {
      return t(amount > 0 ? 'surplus' : 'shortage', { amount: formatMoney(Math.abs(amount)) });
    }
    return formatMoney(amount);
  }

  return (
    <li className="flex items-start gap-3 px-4 py-3">
      <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted">
        <Icon className="size-4" />
      </span>
      <span className="flex min-w-0 flex-1 flex-col gap-0.5">
        <span className="text-[15px]">
          <span className="font-semibold">{entry.actorName}</span> {t(`actions.${entry.action}`)}{' '}
          {entry.targetPath ? (
            <Link href={`/panel/${business.slug}/${entry.targetPath}`} className="font-semibold text-primary hover:underline">
              {entry.target}
            </Link>
          ) : (
            <span className="font-semibold">{entry.target}</span>
          )}
        </span>
        {details.length > 0 && <span className="text-[13px] text-ink-soft">{details.join(' · ')}</span>}
        <span className="text-[13px] text-secondary">{[dateTime(entry.at), branch].filter(Boolean).join(' · ')}</span>
      </span>
    </li>
  );
}
