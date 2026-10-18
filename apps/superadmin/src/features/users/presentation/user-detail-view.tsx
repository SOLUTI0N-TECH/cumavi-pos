'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { Button, Card, CardHeader, EmptyState, PageHeader, Skeleton, StatusPill } from '@cumavi-pos/ui';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ArrowLeft, LogOut, Monitor, RotateCcw, Smartphone, UserRound, UserX } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { TargetHistory } from '@/features/audit/presentation/audit-view';
import { useSession, useSignedInSession } from '@/features/session/presentation/session-provider';
import { ActionDialog } from '@/shared/action-dialog';
import { LoadError } from '@/shared/list-states';
import { useCanAdmin } from '@/shared/require-permission';
import { formatPhone, whatsappUrl } from '@/shared/search';
import { useRelativeTime } from '@/shared/use-relative-time';
import { usersRepository } from '../data';
import { type AdminUserDetail, signInMethodKey } from '../domain/admin-user';

const KEY = ['admin', 'users'] as const;

function useUserDetail(id: string) {
  const { api } = useSession();
  const { user } = useSignedInSession();
  const repository = useMemo(() => usersRepository(api, { id: user.id, name: user.displayName }), [api, user.id, user.displayName]);
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: KEY }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'audit'] }),
      queryClient.invalidateQueries({ queryKey: ['admin', 'metrics'] }),
    ]);
  return {
    detail: useQuery({ queryKey: [...KEY, 'detail', id], queryFn: () => repository.get(id) }),
    setActive: useMutation({
      mutationFn: ({ isActive, reason }: { isActive: boolean; reason?: string }) => repository.setActive(id, isActive, reason),
      onSuccess: refresh,
    }),
    signOutAll: useMutation({ mutationFn: (reason: string) => repository.signOutAll(id, reason), onSuccess: refresh }),
  };
}

/** /usuarios/[id] (A2, BP5): how the person signs in, where they work, devices and sessions. */
export function UserDetailView({ id }: { id: string }) {
  const t = useTranslations('userDetail');
  const { detail } = useUserDetail(id);

  return (
    <>
      <Link href="/usuarios" className="mb-4 inline-flex items-center gap-2 text-[15px] font-semibold text-secondary hover:text-primary">
        <ArrowLeft className="size-4" />
        {t('back')}
      </Link>
      {detail.isPending ? (
        <Skeleton className="h-64 w-full rounded-2xl" />
      ) : detail.isError && isApiError(detail.error) && detail.error.code === 'userNotFound' ? (
        <EmptyState icon={<UserRound className="size-7" />} title={t('notFoundTitle')} message={t('notFoundMessage')} />
      ) : detail.isError ? (
        <LoadError error={detail.error} onRetry={() => detail.refetch()} />
      ) : (
        <UserDetail user={detail.data} />
      )}
    </>
  );
}

function UserDetail({ user }: { user: AdminUserDetail }) {
  const t = useTranslations('userDetail');
  const users = useTranslations('users');
  const catalogs = useTranslations('catalogs.signInMethods');
  const common = useTranslations('common');
  const format = useFormatter();
  const relativeTime = useRelativeTime();
  const can = useCanAdmin();
  const { user: me } = useSignedInSession();
  const { setActive, signOutAll } = useUserDetail(user.id);
  const [dialog, setDialog] = useState<'deactivate' | 'reactivate' | 'signOut' | null>(null);
  const manage = can('platform.users.manage') && user.id !== me.id;
  const whatsapp = whatsappUrl(user.phone);
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  return (
    <>
      <PageHeader
        title={user.displayName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <StatusPill tone={user.isActive ? 'success' : 'error'} dot>
              {user.isActive ? users('active') : users('inactive')}
            </StatusPill>
            {t('since', { date: date(user.createdAt) })}
          </span>
        }
        actions={
          manage && (
            <>
              {user.isActive && user.activeSessions > 0 && (
                <Button size="sm" variant="secondary" onClick={() => setDialog('signOut')}>
                  <LogOut className="size-4" />
                  {t('signOutAll')}
                </Button>
              )}
              {user.isActive ? (
                <Button size="sm" variant="danger" onClick={() => setDialog('deactivate')}>
                  <UserX className="size-4" />
                  {users('deactivate')}
                </Button>
              ) : (
                <Button size="sm" onClick={() => setDialog('reactivate')}>
                  <RotateCcw className="size-4" />
                  {users('reactivate')}
                </Button>
              )}
            </>
          )
        }
      />

      {!user.isActive && user.deactivatedAt && (
        <div role="status" className="mb-5 rounded-2xl bg-error-surface p-4 text-error-text">
          <p className="font-semibold">{t('deactivatedBanner', { date: date(user.deactivatedAt) })}</p>
          {user.deactivatedReason && <p className="text-[15px]">{user.deactivatedReason}</p>}
        </div>
      )}

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('contact')} />
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            <Row label={t('phone')}>
              {user.phone ? (
                <span className="flex flex-wrap items-center gap-2">
                  {formatPhone(user.phone)}
                  {whatsapp && (
                    <a href={whatsapp} target="_blank" rel="noopener noreferrer" className="font-semibold text-info-text hover:underline">
                      {t('whatsapp')}
                    </a>
                  )}
                </span>
              ) : (
                common('empty')
              )}
            </Row>
            <Row label={t('email')}>{user.email ?? common('empty')}</Row>
            <Row label={t('lastLogin')}>{user.lastLoginAt ? relativeTime(user.lastLoginAt) : common('never')}</Row>
            <Row label={t('sessions')}>{t('sessionsCount', { count: user.activeSessions })}</Row>
          </dl>
        </Card>
        <Card>
          <CardHeader title={t('identities')} description={t('identitiesHint')} />
          <ul className="flex flex-col divide-y divide-divider-soft">
            {user.identities.map((identity) => (
              <li key={identity.method} className="flex items-center justify-between gap-3 py-2.5">
                <span className="flex flex-col">
                  <span className="font-semibold">{catalogs(signInMethodKey(identity.method))}</span>
                  <span className="text-[13px] text-secondary">
                    {identity.method === 'phone' ? formatPhone(identity.identifier) : identity.identifier}
                  </span>
                </span>
                <span className="text-[13px] text-secondary">{t('linked', { date: date(identity.linkedAt) })}</span>
              </li>
            ))}
          </ul>
        </Card>
        <Card>
          <CardHeader title={t('memberships')} />
          {user.memberships.length === 0 ? (
            <p className="text-sm text-secondary">{t('noMemberships')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-divider-soft">
              {user.memberships.map((membership) => (
                <li key={membership.businessId} className="flex items-center justify-between gap-3 py-2.5">
                  <Link href={`/negocios/${membership.businessId}`} className="font-semibold hover:underline">
                    {membership.businessName}
                  </Link>
                  <span className="text-[13px] text-secondary">
                    {membership.isOwner ? `${membership.roleName} · ${users('owner')}` : membership.roleName}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </Card>
        <Card>
          <CardHeader title={t('devices')} description={t('devicesHint')} />
          {user.devices.length === 0 ? (
            <p className="text-sm text-secondary">{t('noDevices')}</p>
          ) : (
            <ul className="flex flex-col divide-y divide-divider-soft">
              {user.devices.map((device) => {
                const Icon = device.platform === 'web' ? Monitor : Smartphone;
                return (
                  <li key={device.id} className="flex items-center gap-3 py-2.5">
                    <Icon className="size-5 shrink-0 text-secondary" />
                    <span className="flex min-w-0 flex-1 flex-col">
                      <span className="truncate font-semibold">{device.name}</span>
                      <span className="text-[13px] text-secondary">
                        {[t(`platforms.${device.platform}`), device.appVersion && t('appVersion', { version: device.appVersion })]
                          .filter(Boolean)
                          .join(' · ')}
                      </span>
                    </span>
                    <span className="text-[13px] whitespace-nowrap text-secondary">{relativeTime(device.lastSeenAt)}</span>
                  </li>
                );
              })}
            </ul>
          )}
        </Card>
      </div>

      {can('platform.audit.view') && (
        <section className="mt-6" aria-label={t('history')}>
          <CardHeader title={t('history')} className="mb-3" />
          <TargetHistory targetId={user.id} />
        </section>
      )}

      <ActionDialog
        open={dialog === 'deactivate'}
        onOpenChange={(open) => setDialog(open ? 'deactivate' : null)}
        title={users('deactivateTitle', { name: user.displayName })}
        message={users('deactivateWarning')}
        confirmLabel={users('confirmDeactivate')}
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          await setActive.mutateAsync({ isActive: false, reason });
          toast.success(users('deactivated'));
        }}
      />
      <ActionDialog
        open={dialog === 'reactivate'}
        onOpenChange={(open) => setDialog(open ? 'reactivate' : null)}
        title={users('reactivateTitle', { name: user.displayName })}
        message={users('reactivateMessage')}
        confirmLabel={users('confirmReactivate')}
        tone="primary"
        onConfirm={async () => {
          await setActive.mutateAsync({ isActive: true });
          toast.success(users('reactivated'));
        }}
      />
      <ActionDialog
        open={dialog === 'signOut'}
        onOpenChange={(open) => setDialog(open ? 'signOut' : null)}
        title={t('signOutTitle', { name: user.displayName })}
        message={t('signOutMessage', { count: user.activeSessions })}
        confirmLabel={t('signOutAll')}
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          await signOutAll.mutateAsync(reason);
          toast.success(t('signedOut', { name: user.displayName }));
        }}
      />
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <>
      <dt className="text-[15px] text-secondary">{label}</dt>
      <dd className="font-semibold">{children}</dd>
    </>
  );
}
