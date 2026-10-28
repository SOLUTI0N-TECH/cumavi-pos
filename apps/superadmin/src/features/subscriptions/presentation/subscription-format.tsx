'use client';

import { StatusPill } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { useFormatter, useNow, useTranslations } from 'next-intl';
import { useCallback } from 'react';

import { isOverdue, type Plan, type SubscriptionInvoice, type SubscriptionStatus } from '../domain/subscription';

const STATUS_TONES = {
  trialing: 'info',
  active: 'success',
  past_due: 'warning',
  expired: 'error',
  cancelled: 'neutral',
} as const;

export function SubscriptionStatusPill({ status }: { status: SubscriptionStatus }) {
  const t = useTranslations('catalogs.subscriptionStatus');
  return <StatusPill tone={STATUS_TONES[status]}>{t(status)}</StatusPill>;
}

/** Pending, overdue, paid, courtesy or void. */
export function InvoiceStatusPill({ invoice }: { invoice: Pick<SubscriptionInvoice, 'status' | 'dueAt' | 'method'> }) {
  const t = useTranslations('catalogs.invoiceStatus');
  const now = useNow({ updateInterval: 60_000 });
  if (invoice.status === 'pending') {
    return isOverdue(invoice, now.getTime()) ? (
      <StatusPill tone="error">{t('overdue')}</StatusPill>
    ) : (
      <StatusPill tone="warning">{t('pending')}</StatusPill>
    );
  }
  if (invoice.status === 'paid') {
    return <StatusPill tone={invoice.method === 'courtesy' ? 'info' : 'success'}>{t(invoice.method === 'courtesy' ? 'courtesy' : 'paid')}</StatusPill>;
  }
  return <StatusPill tone="neutral">{t('void')}</StatusPill>;
}

const INTERVAL_KEYS = { 1: 'month', 3: 'quarter', 6: 'semester', 12: 'year' } as const;

/** "Bs 100,00 / mes". */
export function usePlanPrice(): (plan: Pick<Plan, 'price' | 'intervalMonths'>) => string {
  const t = useTranslations('subscriptions');
  const catalogs = useTranslations('catalogs.intervals');
  return useCallback(
    (plan) =>
      t('price', {
        amount: formatMoney(plan.price),
        interval: catalogs(INTERVAL_KEYS[plan.intervalMonths as keyof typeof INTERVAL_KEYS] ?? 'month'),
      }),
    [t, catalogs],
  );
}

export function intervalKey(months: number): (typeof INTERVAL_KEYS)[keyof typeof INTERVAL_KEYS] {
  return INTERVAL_KEYS[months as keyof typeof INTERVAL_KEYS] ?? 'month';
}

/** Date of a subscription event in Bolivia: "24 dic 2026". */
export function useSubscriptionDate(): (iso: string) => string {
  const format = useFormatter();
  return useCallback((iso: string) => format.dateTime(new Date(iso), { dateStyle: 'medium' }), [format]);
}

/** "en 5 días", "hoy", "hace 3 días". */
export function useDaysFrom(): (iso: string) => string {
  const t = useTranslations('subscriptions');
  const now = useNow({ updateInterval: 60_000 });
  return useCallback(
    (iso: string) => {
      const days = Math.round((Date.parse(iso) - now.getTime()) / (24 * 60 * 60 * 1000));
      return days >= 0 ? t('inDays', { days }) : t('daysAgo', { days: -days });
    },
    [t, now],
  );
}
