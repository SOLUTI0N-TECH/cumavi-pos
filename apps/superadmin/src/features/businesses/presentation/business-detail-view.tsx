'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { Button, buttonClasses, Card, CardHeader, EmptyState, PageHeader, Skeleton, StatCard, StatusPill } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { AlertTriangle, ArrowLeft, Ban, MessageCircle, RotateCcw, SearchX } from 'lucide-react';
import Link from 'next/link';
import { useFormatter, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { TargetHistory } from '@/features/audit/presentation/audit-view';
import { ActionDialog } from '@/shared/action-dialog';
import { adminConfig } from '@/shared/config';
import { LoadError } from '@/shared/list-states';
import { useCanAdmin } from '@/shared/require-permission';
import { formatPhone, whatsappUrl } from '@/shared/search';
import { useRelativeTime } from '@/shared/use-relative-time';
import type { AdminBusinessDetail } from '../domain/admin-business';
import { BusinessStatusPill } from './business-status-pill';
import { useBusiness, useBusinessStatusChange } from './use-businesses';

/** /negocios/[id]: profile, owner, aggregated metrics, branches; suspend or reactivate. */
export function BusinessDetailView({ id }: { id: string }) {
  const t = useTranslations('businessDetail');
  const query = useBusiness(id);

  return (
    <>
      <Link
        href="/negocios"
        className="mb-4 inline-flex items-center gap-2 text-[15px] font-semibold text-secondary hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        {t('back')}
      </Link>
      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-28 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : query.isError ? (
        isApiError(query.error) && query.error.status === 404 ? (
          <EmptyState icon={<SearchX className="size-7" />} title={t('notFoundTitle')} message={t('notFoundMessage')} />
        ) : (
          <LoadError error={query.error} onRetry={() => query.refetch()} />
        )
      ) : (
        <BusinessDetail business={query.data} />
      )}
    </>
  );
}

function BusinessDetail({ business }: { business: AdminBusinessDetail }) {
  const t = useTranslations('businessDetail');
  const catalogs = useTranslations('catalogs');
  const common = useTranslations('common');
  const list = useTranslations('businesses');
  const format = useFormatter();
  const relativeTime = useRelativeTime();
  const can = useCanAdmin();
  const statusChange = useBusinessStatusChange();
  const [dialog, setDialog] = useState<'suspend' | 'reactivate' | null>(null);
  const whatsapp = whatsappUrl(business.owner.phone);
  const date = (iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' });

  const actions = can('platform.businesses.manage') ? (
    business.status === 'active' ? (
      <Button variant="danger" size="sm" onClick={() => setDialog('suspend')}>
        <Ban className="size-4" />
        {t('suspend')}
      </Button>
    ) : business.status === 'suspended' ? (
      <Button size="sm" onClick={() => setDialog('reactivate')}>
        <RotateCcw className="size-4" />
        {t('reactivate')}
      </Button>
    ) : null
  ) : null;

  return (
    <>
      <PageHeader
        title={business.name}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <BusinessStatusPill status={business.status} />
            {catalogs(`businessTypes.${business.type}`)}
          </span>
        }
        actions={actions}
      />

      {business.status === 'suspended' && business.suspendedAt && (
        <div role="status" className="mb-5 flex gap-3 rounded-2xl bg-error-surface p-4 text-error-text">
          <AlertTriangle className="mt-0.5 size-5 shrink-0" />
          <div className="flex flex-col gap-1">
            <span className="font-semibold">{t('suspendedBanner', { date: date(business.suspendedAt) })}</span>
            {business.suspendedReason && <span className="text-[15px]">{business.suspendedReason}</span>}
          </div>
        </div>
      )}

      <div className="mb-4 grid grid-cols-2 gap-4 lg:grid-cols-5">
        <StatCard label={t('metrics.branches')} value={business.metrics.branches} />
        <StatCard label={t('metrics.members')} value={business.metrics.members} />
        <StatCard label={t('metrics.products')} value={business.metrics.products} />
        <StatCard
          label={t('metrics.sales30d')}
          value={<span className="text-xl">{formatMoney(business.metrics.sales30d.amount)}</span>}
          detail={[
            list('salesCount', { count: business.metrics.sales30d.count }),
            business.metrics.orders30d.count > 0 ? t('ordersCount', { count: business.metrics.orders30d.count }) : null,
          ]
            .filter(Boolean)
            .join(' · ')}
        />
        <StatCard
          className="col-span-2 lg:col-span-1"
          label={t('metrics.lastActivity')}
          value={
            <span className="text-lg">
              {business.metrics.lastActivityAt
                ? relativeTime(business.metrics.lastActivityAt)
                : common('never')}
            </span>
          }
        />
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <Card>
          <CardHeader title={t('data')} />
          <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            <Row label={t('storeLink')}>
              <a
                href={`${adminConfig.webUrl}/${business.slug}/`}
                target="_blank"
                rel="noopener"
                className="font-semibold text-info-text hover:underline"
              >
                /{business.slug}
              </a>
            </Row>
            <Row label={t('location')}>
              {business.city}, {catalogs(`departments.${business.department}`)}
            </Row>
            <Row label={t('taxId')}>{business.taxId ?? common('empty')}</Row>
            <Row label={t('onlineStore')}>
              <StatusPill tone={business.onlineStoreEnabled ? 'success' : 'neutral'}>
                {business.onlineStoreEnabled ? t('onlineEnabled') : t('onlineDisabled')}
              </StatusPill>
            </Row>
            <Row label={t('registered')}>{date(business.createdAt)}</Row>
          </dl>
        </Card>

        <Card>
          <CardHeader title={t('owner')} />
          {can('platform.users.view') ? (
            <Link href={`/usuarios/${business.owner.id}`} className="text-lg font-bold hover:underline">
              {business.owner.displayName}
            </Link>
          ) : (
            <p className="text-lg font-bold">{business.owner.displayName}</p>
          )}
          <p className="text-[15px] text-secondary">
            {[formatPhone(business.owner.phone), business.owner.email].filter(Boolean).join(' · ') || common('empty')}
          </p>
          {whatsapp && (
            <a href={whatsapp} target="_blank" rel="noopener" className={`${buttonClasses('secondary', 'sm')} mt-4`}>
              <MessageCircle className="size-4" />
              {t('whatsapp')}
            </a>
          )}
        </Card>

        <Card className="lg:col-span-2">
          <CardHeader title={t('branches')} />
          <ul className="flex flex-col divide-y divide-divider-soft">
            {business.branches.map((branch) => (
              <li key={branch.id} className="flex flex-wrap items-center gap-3 py-3">
                <span className="w-9 text-[13px] font-bold text-secondary">{branch.code}</span>
                <span className="font-semibold">{branch.name}</span>
                <span className="text-[13px] text-secondary">
                  {[branch.zone, branch.city].filter(Boolean).join(', ')}
                </span>
                {branch.isDefault && <StatusPill tone="info">{t('defaultBranch')}</StatusPill>}
                {!branch.isActive && <StatusPill tone="neutral">{t('inactiveBranch')}</StatusPill>}
              </li>
            ))}
          </ul>
        </Card>
      </div>

      <p className="mt-6 text-[13px] text-placeholder">{t('privacyNote')}</p>

      {can('platform.audit.view') && (
        <section className="mt-6" aria-label={t('history')}>
          <CardHeader title={t('history')} className="mb-3" />
          <TargetHistory targetId={business.id} />
        </section>
      )}

      <ActionDialog
        open={dialog === 'suspend'}
        onOpenChange={(open) => setDialog(open ? 'suspend' : null)}
        title={t('suspendTitle', { name: business.name })}
        message={t('suspendWarning')}
        confirmLabel={t('confirmSuspend')}
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          await statusChange.mutateAsync({ id: business.id, suspend: true, reason });
          toast.success(t('suspended'));
        }}
      />
      <ActionDialog
        open={dialog === 'reactivate'}
        onOpenChange={(open) => setDialog(open ? 'reactivate' : null)}
        title={t('reactivateTitle', { name: business.name })}
        message={t('reactivateMessage')}
        confirmLabel={t('confirmReactivate')}
        tone="primary"
        onConfirm={async () => {
          await statusChange.mutateAsync({ id: business.id, suspend: false });
          toast.success(t('reactivated'));
        }}
      />
    </>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-sm font-semibold text-secondary">{label}</dt>
      <dd className="text-[15px]">{children}</dd>
    </div>
  );
}
