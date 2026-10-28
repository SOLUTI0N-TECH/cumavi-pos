'use client';

import { Button, Chip, EmptyState, Input, PageHeader, Select } from '@cumavi-pos/ui';
import { useInfiniteQuery } from '@tanstack/react-query';
import { Building2, CreditCard, ScrollText, ShieldCheck, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { useMemo } from 'react';

import { useSession } from '@/features/session/presentation/session-provider';
import { ListSkeleton, LoadError } from '@/shared/list-states';
import { useListParams } from '@/shared/use-list-params';
import { adminAuditRepository } from '../data';
import { ADMIN_AUDIT_GROUPS, type AdminAuditEntry, type AdminAuditGroup, type AdminAuditQuery, groupOf } from '../domain/admin-audit';

const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;
const ICONS = { businesses: Building2, subscriptions: CreditCard, users: UserRound, team: ShieldCheck } as const;

/** Entries of the audit log, newest first, a page at a time. */
export function useAdminAudit(query: Omit<AdminAuditQuery, 'cursor'>, { enabled = true }: { enabled?: boolean } = {}) {
  const { api } = useSession();
  const repository = useMemo(() => adminAuditRepository(api), [api]);
  return useInfiniteQuery({
    queryKey: ['admin', 'audit', query],
    queryFn: ({ pageParam }) => repository.list({ ...query, cursor: pageParam ?? undefined }),
    initialPageParam: null as string | null,
    getNextPageParam: (last) => last.nextCursor,
    enabled,
  });
}

/** /auditoria (A2, BP4): what the Cumavi team did, with reason, date and IP (PLA-R3). */
export function AuditView() {
  const t = useTranslations('audit');
  const list = useListParams(ADMIN_AUDIT_GROUPS);
  const actorId = list.get('persona');
  const from = list.get('desde');
  const to = list.get('hasta');
  const audit = useAdminAudit({
    group: list.status,
    actorId,
    from: from && DATE_PATTERN.test(from) ? from : undefined,
    to: to && DATE_PATTERN.test(to) ? to : undefined,
    limit: 30,
  });
  const items = audit.data?.pages.flatMap((page) => page.items) ?? [];
  // Who appears in the latest entries, for the person filter.
  const recent = useAdminAudit({ limit: 100 });
  const people = useMemo(
    () => [...new Map((recent.data?.pages[0]?.items ?? []).map((entry) => [entry.actorId, entry.actorName]))],
    [recent.data],
  );

  return (
    <>
      <PageHeader title={t('title')} description={t('description')} />
      <div className="mb-5 flex flex-col gap-3">
        <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1" role="group" aria-label={t('group')}>
          <Chip selected={!list.status} onClick={() => list.setStatus(undefined)}>
            {t('groups.all')}
          </Chip>
          {ADMIN_AUDIT_GROUPS.map((group) => (
            <Chip key={group} selected={list.status === group} onClick={() => list.setStatus(group)}>
              {t(`groups.${group}`)}
            </Chip>
          ))}
        </div>
        <div className="flex flex-wrap items-center gap-3">
          <Select
            aria-label={t('person')}
            value={actorId ?? ''}
            onChange={(event) => list.setFilters({ persona: event.target.value || undefined })}
            className="w-52"
          >
            <option value="">{t('everyone')}</option>
            {people.map(([id, name]) => (
              <option key={id} value={id}>
                {name}
              </option>
            ))}
          </Select>
          <Input type="date" aria-label={t('from')} title={t('from')} className="w-40" value={from ?? ''} max={to} onChange={(event) => list.setFilters({ desde: event.target.value || undefined })} />
          <Input type="date" aria-label={t('to')} title={t('to')} className="w-40" value={to ?? ''} min={from} onChange={(event) => list.setFilters({ hasta: event.target.value || undefined })} />
        </div>
      </div>
      {audit.isPending ? (
        <ListSkeleton />
      ) : audit.isError ? (
        <LoadError error={audit.error} onRetry={() => audit.refetch()} />
      ) : items.length === 0 ? (
        <EmptyState icon={<ScrollText className="size-7" />} title={t('emptyTitle')} message={t('emptyMessage')} />
      ) : (
        <>
          <AuditList entries={items} />
          {audit.hasNextPage && (
            <div className="flex justify-center pt-4">
              <Button variant="secondary" loading={audit.isFetchingNextPage} onClick={() => audit.fetchNextPage()}>
                {t('more')}
              </Button>
            </div>
          )}
        </>
      )}
    </>
  );
}

/** Rows of the log as sentences: "Ana Vargas suspendió Calzados Amazonía". */
export function AuditList({ entries }: { entries: AdminAuditEntry[] }) {
  const t = useTranslations('audit');
  const format = useFormatter();
  return (
    <ol className="flex flex-col divide-y divide-divider-soft rounded-2xl border border-divider bg-surface">
      {entries.map((entry) => {
        const Icon = ICONS[groupOf(entry.action) as AdminAuditGroup];
        const href =
          entry.targetType === 'business'
            ? groupOf(entry.action) === 'subscriptions'
              ? `/suscripciones/${entry.targetId}`
              : `/negocios/${entry.targetId}`
            : entry.targetType === 'plan'
              ? '/suscripciones/planes'
              : `/usuarios/${entry.targetId}`;
        // Dates (a new end of trial) are stored as `YYYY-MM-DD`.
        const value = (text: string | null) =>
          text && DATE_PATTERN.test(text) ? format.dateTime(new Date(`${text}T16:00:00Z`), { dateStyle: 'medium' }) : text;
        const change = entry.from && entry.to ? `${value(entry.from)} → ${value(entry.to)}` : value(entry.to ?? entry.from);
        return (
          <li key={entry.id} className="flex items-start gap-3 px-4 py-3">
            <span className="mt-0.5 flex size-9 shrink-0 items-center justify-center rounded-full bg-surface-muted">
              <Icon className="size-4" />
            </span>
            <span className="flex min-w-0 flex-1 flex-col gap-0.5">
              <span className="text-[15px]">
                <span className="font-semibold">{entry.actorName}</span> {t(`actions.${entry.action}`)}{' '}
                <Link href={href} className="font-semibold text-info-text hover:underline">
                  {entry.targetName}
                </Link>
              </span>
              {(entry.reason || change) && (
                <span className="text-[13px] text-ink-soft">{[change, entry.reason].filter(Boolean).join(' · ')}</span>
              )}
              <span className="text-[13px] text-secondary">
                {[format.dateTime(new Date(entry.at), { dateStyle: 'medium', timeStyle: 'short' }), entry.ip && t('ip', { ip: entry.ip })]
                  .filter(Boolean)
                  .join(' · ')}
              </span>
            </span>
          </li>
        );
      })}
    </ol>
  );
}

/** Latest entries about one business or user, for its detail page. */
export function TargetHistory({ targetId }: { targetId: string }) {
  const t = useTranslations('audit');
  const audit = useAdminAudit({ targetId, limit: 10 });
  const items = audit.data?.pages.flatMap((page) => page.items) ?? [];
  if (audit.isPending) return <ListSkeleton rows={2} />;
  if (audit.isError) return <LoadError error={audit.error} onRetry={() => audit.refetch()} />;
  if (items.length === 0) return <p className="text-sm text-secondary">{t('noHistory')}</p>;
  return <AuditList entries={items} />;
}
