'use client';

import {
  Avatar,
  Button,
  Chip,
  EmptyState,
  PageHeader,
  pageCountOf,
  Pagination,
  SearchField,
  StatusPill,
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeaderCell,
  TableRow,
} from '@cumavi-pos/ui';
import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { UserRound } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useSession, useSignedInSession } from '@/features/session/presentation/session-provider';
import { ActionDialog } from '@/shared/action-dialog';
import { ListSkeleton, LoadError } from '@/shared/list-states';
import { useCanAdmin } from '@/shared/require-permission';
import { formatPhone } from '@/shared/search';
import { useListParams } from '@/shared/use-list-params';
import { useRelativeTime } from '@/shared/use-relative-time';
import { usersRepository } from '../data';
import { type AdminUser, signInMethodKey } from '../domain/admin-user';

const PAGE_SIZE = 20;
const STATUSES = ['active', 'inactive'] as const;
const KEY = ['admin', 'users'] as const;

/** /usuarios: every account of the platform; deactivate or reactivate (AUT-R4). */
export function UsersView() {
  const t = useTranslations('users');
  const common = useTranslations('common');
  const { api } = useSession();
  const { user: me } = useSignedInSession();
  const repository = useMemo(() => usersRepository(api, { id: me.id, name: me.displayName }), [api, me.id, me.displayName]);
  const queryClient = useQueryClient();
  const list = useListParams(STATUSES);
  const filters = { q: list.q || undefined, status: list.status, page: list.page, limit: PAGE_SIZE };
  const query = useQuery({
    queryKey: [...KEY, filters],
    queryFn: () => repository.list(filters),
    placeholderData: keepPreviousData,
  });
  const setActive = useMutation({
    mutationFn: ({ id, isActive, reason }: { id: string; isActive: boolean; reason?: string }) =>
      repository.setActive(id, isActive, reason),
    onSuccess: () =>
      Promise.all([
        queryClient.invalidateQueries({ queryKey: KEY }),
        queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
      ]),
  });
  const [target, setTarget] = useState<AdminUser | null>(null);
  const data = query.data;
  const filtered = Boolean(list.q || list.status);

  return (
    <>
      <PageHeader title={t('title')} description={data ? t('count', { count: data.total }) : t('description')} />

      <div className="mb-5 flex flex-col gap-3 lg:flex-row lg:items-center">
        <SearchField
          className="lg:max-w-md"
          value={list.searchText}
          onValueChange={list.setSearchText}
          label={t('searchLabel')}
          clearLabel={common('clear')}
          placeholder={t('searchPlaceholder')}
        />
        <div className="scroll-row -mx-1 flex gap-2 overflow-x-auto px-1 pb-1" role="group" aria-label={t('columns.status')}>
          <Chip selected={!list.status} onClick={() => list.setStatus(undefined)}>
            {t('filters.all')}
          </Chip>
          {STATUSES.map((status) => (
            <Chip key={status} selected={list.status === status} onClick={() => list.setStatus(status)}>
              {t(`filters.${status}`)}
            </Chip>
          ))}
        </div>
      </div>

      {query.isPending ? (
        <ListSkeleton />
      ) : query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : query.data.items.length === 0 ? (
        <EmptyState
          dashed={filtered}
          icon={<UserRound className="size-7" />}
          title={t('emptyTitle')}
          message={filtered ? t('emptyFiltered') : t('description')}
        />
      ) : (
        <div className={query.isFetching ? 'opacity-70 transition-opacity' : undefined}>
          <UsersTable users={query.data.items} onToggle={setTarget} />
          <Pagination
            page={query.data.page}
            pageCount={pageCountOf(query.data.total, query.data.limit)}
            onPageChange={list.setPage}
            summary={common('page', { page: query.data.page, pages: pageCountOf(query.data.total, query.data.limit) })}
            previousLabel={common('previous')}
            nextLabel={common('next')}
          />
        </div>
      )}

      {target && (
        <ActionDialog
          open
          onOpenChange={(open) => !open && setTarget(null)}
          title={
            target.isActive
              ? t('deactivateTitle', { name: target.displayName })
              : t('reactivateTitle', { name: target.displayName })
          }
          message={target.isActive ? t('deactivateWarning') : t('reactivateMessage')}
          confirmLabel={target.isActive ? t('confirmDeactivate') : t('confirmReactivate')}
          tone={target.isActive ? 'danger' : 'primary'}
          requireReason={target.isActive}
          onConfirm={async (reason) => {
            await setActive.mutateAsync({ id: target.id, isActive: !target.isActive, reason: reason || undefined });
            toast.success(target.isActive ? t('deactivated') : t('reactivated'));
          }}
        />
      )}
    </>
  );
}

function UsersTable({ users, onToggle }: { users: AdminUser[]; onToggle: (user: AdminUser) => void }) {
  const t = useTranslations('users');
  const catalogs = useTranslations('catalogs.signInMethods');
  const common = useTranslations('common');
  const relativeTime = useRelativeTime();
  const can = useCanAdmin();
  const { user: me } = useSignedInSession();
  const manage = can('platform.users.manage');

  return (
    <Table>
      <TableHead>
        <tr>
          <TableHeaderCell>{t('columns.user')}</TableHeaderCell>
          <TableHeaderCell className="hidden md:table-cell">{t('columns.methods')}</TableHeaderCell>
          <TableHeaderCell className="hidden lg:table-cell">{t('columns.businesses')}</TableHeaderCell>
          <TableHeaderCell className="hidden md:table-cell">{t('columns.lastLogin')}</TableHeaderCell>
          <TableHeaderCell>{t('columns.status')}</TableHeaderCell>
          {manage && <TableHeaderCell className="text-right">{t('columns.actions')}</TableHeaderCell>}
        </tr>
      </TableHead>
      <TableBody>
        {users.map((user) => {
          const isMe = user.id === me.id;
          return (
            <TableRow key={user.id}>
              <TableCell>
                <div className="flex items-center gap-3">
                  <Avatar name={user.displayName} size="sm" />
                  <div className="flex min-w-0 flex-col">
                    <Link href={`/usuarios/${user.id}`} className="truncate font-semibold hover:underline">
                      {user.displayName}
                      {isMe && <span className="ml-2 text-[13px] font-normal text-secondary">({t('you')})</span>}
                    </Link>
                    <span className="truncate text-[13px] text-secondary">
                      {[formatPhone(user.phone), user.email].filter(Boolean).join(' · ') || common('empty')}
                    </span>
                  </div>
                </div>
              </TableCell>
              <TableCell className="hidden md:table-cell">
                <div className="flex flex-wrap gap-1.5">
                  {user.signInMethods.map((method) => (
                    <StatusPill key={method} tone="neutral" className="py-0.5">
                      {catalogs(signInMethodKey(method))}
                    </StatusPill>
                  ))}
                </div>
              </TableCell>
              <TableCell className="hidden text-[13px] text-secondary lg:table-cell">
                {user.memberships.length === 0
                  ? t('businessesCount', { count: 0 })
                  : user.memberships
                      .map((membership) =>
                        membership.isOwner ? `${membership.businessName} (${t('owner')})` : membership.businessName,
                      )
                      .join(', ')}
              </TableCell>
              <TableCell className="hidden whitespace-nowrap text-secondary md:table-cell">
                {user.lastLoginAt ? relativeTime(user.lastLoginAt) : common('never')}
              </TableCell>
              <TableCell>
                <StatusPill tone={user.isActive ? 'success' : 'error'} dot className="whitespace-nowrap">
                  {user.isActive ? t('active') : t('inactive')}
                </StatusPill>
              </TableCell>
              {manage && (
                <TableCell className="text-right">
                  {!isMe && (
                    <Button variant={user.isActive ? 'secondary' : 'primary'} size="sm" onClick={() => onToggle(user)}>
                      {user.isActive ? t('deactivate') : t('reactivate')}
                    </Button>
                  )}
                </TableCell>
              )}
            </TableRow>
          );
        })}
      </TableBody>
    </Table>
  );
}
