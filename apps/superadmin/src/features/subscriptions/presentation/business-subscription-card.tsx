'use client';

import { buttonClasses, Card, CardHeader, Skeleton } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { ArrowRight } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { LoadError } from '@/shared/list-states';
import { SubscriptionStatusPill, useDaysFrom, usePlanPrice, useSubscriptionDate } from './subscription-format';
import { useSubscription } from './use-subscriptions';

/** The business's plan and dates in its detail page; the actions live in /suscripciones/[id]. */
export function BusinessSubscriptionCard({ businessId, className }: { businessId: string; className?: string }) {
  const t = useTranslations('businessDetail.subscription');
  const list = useTranslations('subscriptions');
  const query = useSubscription(businessId);
  const price = usePlanPrice();
  const date = useSubscriptionDate();
  const daysFrom = useDaysFrom();

  return (
    <Card className={className}>
      <CardHeader
        title={t('title')}
        action={
          <Link href={`/suscripciones/${businessId}`} className={buttonClasses('secondary', 'sm')}>
            {t('open')}
            <ArrowRight className="size-4" />
          </Link>
        }
      />
      {query.isPending ? (
        <Skeleton className="h-16 w-full rounded-xl" />
      ) : query.isError ? (
        <LoadError error={query.error} onRetry={() => query.refetch()} />
      ) : (
        <div className="flex flex-wrap items-start gap-x-10 gap-y-3">
          <div className="flex flex-col gap-1">
            <SubscriptionStatusPill status={query.data.status} />
            <span className="font-semibold">
              {query.data.plan.name} · {price(query.data.plan)}
            </span>
          </div>
          <div className="flex flex-col text-[15px]">
            <span>
              {query.data.status === 'trialing' || !query.data.paidThrough
                ? list('trialUntil', { date: date(query.data.trialEndsAt) })
                : list('paidUntil', { date: date(query.data.periodEnd) })}
            </span>
            <span className="text-[13px] text-secondary">{daysFrom(query.data.status === 'trialing' ? query.data.trialEndsAt : query.data.periodEnd)}</span>
          </div>
          <div className="flex flex-col text-[15px]">
            {query.data.pendingInvoice ? (
              <span>{list('dueOn', { amount: formatMoney(query.data.pendingInvoice.amount), date: date(query.data.pendingInvoice.dueAt) })}</span>
            ) : (
              <span className="text-secondary">{list('noCharge')}</span>
            )}
            {query.data.paymentReport?.status === 'pending' && <span className="text-[13px] font-semibold text-info-text">{list('reported')}</span>}
          </div>
        </div>
      )}
    </Card>
  );
}
