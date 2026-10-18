'use client';

import {
  Button,
  cn,
  EmptyState,
  formatMoney,
  Input,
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
import { History } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useBranch } from '@/panel/features/branches/presentation/use-branches';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { useListParams } from '@/panel/shared/use-list-params';
import { type CashSession, differenceLevel, totalsOf } from '../domain/cash';
import { CashLayout } from './open-sessions-view';
import { useCashSessions } from './use-cash';

const PAGE_SIZE = 25;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

/** Caja → Historial (N4): closings of the active branch with expected, counted and difference. */
export function SessionsHistoryView() {
  const t = useTranslations('panel.cash.history');
  const { branch } = useActiveBusiness();
  const params = useListParams();
  const registers = useBranch(branch?.id ?? '');
  const from = params.get('desde');
  const to = params.get('hasta');
  const query = {
    status: 'closed' as const,
    registerId: params.get('caja'),
    from: from && DATE_PATTERN.test(from) ? from : undefined,
    to: to && DATE_PATTERN.test(to) ? to : undefined,
    withDifference: params.get('diferencia') === '1' || undefined,
    limit: PAGE_SIZE,
  };
  const sessions = useCashSessions(query);
  const items = sessions.data?.pages.flatMap((page) => page.items) ?? [];
  const totals = totalsOf(items);
  const filtered = Boolean(query.registerId || query.from || query.to || query.withDifference);

  return (
    <RequirePermission anyOf={['cash.view_all_sessions']}>
      <CashLayout description={branch ? t('description', { branch: branch.name }) : undefined}>
        <div className="mb-4 flex flex-col gap-3 md:flex-row md:flex-wrap md:items-end">
          <label className="flex flex-col gap-1.5 md:w-48">
            <span className="text-sm font-semibold">{t('register')}</span>
            <Select value={query.registerId ?? ''} onChange={(event) => params.setFilters({ caja: event.target.value || undefined })}>
              <option value="">{t('allRegisters')}</option>
              {registers.data?.cashRegisters.map((register) => (
                <option key={register.id} value={register.id}>
                  {register.name}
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
          <Switch
            className="items-center md:pb-2.5"
            checked={Boolean(query.withDifference)}
            onCheckedChange={(checked) => params.setFilters({ diferencia: checked ? '1' : undefined })}
            label={t('onlyDifference')}
          />
        </div>

        {sessions.isPending ? (
          <PageSkeleton blocks={2} />
        ) : sessions.isError ? (
          <LoadError error={sessions.error} onRetry={() => sessions.refetch()} />
        ) : items.length === 0 ? (
          <EmptyState
            icon={<History className="size-7" />}
            title={filtered ? t('emptyFiltered') : t('emptyTitle')}
            message={filtered ? '' : t('emptyMessage')}
          />
        ) : (
          <>
            <Table aria-busy={sessions.isFetching}>
              <TableHead>
                <tr>
                  <TableHeaderCell>{t('columns.date')}</TableHeaderCell>
                  <TableHeaderCell>{t('columns.register')}</TableHeaderCell>
                  <TableHeaderCell className="hidden lg:table-cell">{t('columns.people')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.sales')}</TableHeaderCell>
                  <TableHeaderCell className="hidden text-right md:table-cell">{t('columns.expected')}</TableHeaderCell>
                  <TableHeaderCell className="hidden text-right md:table-cell">{t('columns.counted')}</TableHeaderCell>
                  <TableHeaderCell className="text-right">{t('columns.difference')}</TableHeaderCell>
                </tr>
              </TableHead>
              <TableBody>
                {items.map((session) => (
                  <SessionRow key={session.id} session={session} />
                ))}
              </TableBody>
              <tfoot className="border-t border-divider bg-surface-muted text-[15px] font-semibold">
                <tr>
                  <td className="px-4 py-3" colSpan={2}>
                    {t('totals', { count: items.length })}
                  </td>
                  <td className="hidden lg:table-cell" />
                  <td className="px-4 py-3 text-right tabular-nums">{formatMoney(totals.sales)}</td>
                  <td className="hidden md:table-cell" colSpan={2} />
                  <td className="px-4 py-3 text-right">
                    <DifferencePill difference={totals.difference} />
                  </td>
                </tr>
              </tfoot>
            </Table>
            {sessions.hasNextPage && (
              <div className="flex justify-center pt-4">
                <Button variant="secondary" loading={sessions.isFetchingNextPage} onClick={() => sessions.fetchNextPage()}>
                  {t('more')}
                </Button>
              </div>
            )}
          </>
        )}
      </CashLayout>
    </RequirePermission>
  );
}

function SessionRow({ session }: { session: CashSession }) {
  const t = useTranslations('panel.cash.history');
  const { business } = useActiveBusiness();
  const dateTime = useDateTime();
  return (
    <TableRow>
      <TableCell className="whitespace-nowrap">
        <Link
          href={`/panel/${business.slug}/caja/sesiones/${session.id}/?sucursal=${session.branchId}`}
          className="font-semibold hover:underline"
        >
          {dateTime(session.openedAt, { withTime: false })}
        </Link>
      </TableCell>
      <TableCell className="whitespace-nowrap">{session.cashRegisterName}</TableCell>
      <TableCell className="hidden text-[13px] text-secondary lg:table-cell">
        {session.closedBy && session.closedBy !== session.openedBy
          ? t('openedAndClosed', { opened: session.openedBy, closed: session.closedBy })
          : session.openedBy}
      </TableCell>
      <TableCell className="text-right whitespace-nowrap tabular-nums">{formatMoney(session.summary.sales.total)}</TableCell>
      <TableCell className="hidden text-right whitespace-nowrap tabular-nums md:table-cell">
        {session.expectedAmount === null ? '—' : formatMoney(session.expectedAmount)}
      </TableCell>
      <TableCell className="hidden text-right whitespace-nowrap tabular-nums md:table-cell">
        {session.countedAmount === null ? '—' : formatMoney(session.countedAmount)}
      </TableCell>
      <TableCell className="text-right">
        {session.difference === null ? '—' : <DifferencePill difference={session.difference} />}
      </TableCell>
    </TableRow>
  );
}

/** Difference of a closing: exact, small (change) or large, as a surplus (+) or shortage (−). */
export function DifferencePill({ difference, className }: { difference: number; className?: string }) {
  const t = useTranslations('panel.cash');
  const level = differenceLevel(difference);
  const tone = level === 'exact' ? 'success' : level === 'small' ? 'warning' : 'error';
  return (
    <StatusPill tone={tone} className={cn('whitespace-nowrap tabular-nums', className)}>
      {level === 'exact'
        ? t('exact')
        : `${difference > 0 ? '+' : '−'}${formatMoney(Math.abs(difference))} · ${difference > 0 ? t('surplus') : t('shortage')}`}
    </StatusPill>
  );
}
