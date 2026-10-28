'use client';

import { AlertTriangle, Info } from 'lucide-react';
import Link from 'next/link';
import { useNow, useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useDateTime } from '@/panel/shared/use-date-time';
import { bannerOf, daysUntil } from '../domain/subscription';
import { useSubscriptionStatus } from './use-subscription';

/**
 * Top of every panel page: the owner hears that the trial ends or the payment
 * is overdue; everyone hears that the business is read-only (SUS-R3).
 */
export function SubscriptionBanner() {
  const t = useTranslations('panel.subscription.banner');
  const { membership, business } = useActiveBusiness();
  const status = useSubscriptionStatus();
  const dateTime = useDateTime();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  if (!status.data) return null;
  const kind = bannerOf(status.data, now, membership.isOwner);
  if (!kind) return null;

  const date = (iso: string) => dateTime(iso, { withTime: false });
  const text =
    kind === 'trialEnding'
      ? t('trialEnding', { days: Math.max(0, daysUntil(status.data.trialEndsAt, now)), date: date(status.data.trialEndsAt) })
      : kind === 'pastDue'
        ? t('pastDue', { grace: date(status.data.graceEndsAt) })
        : kind === 'cancelledEnding'
          ? t('cancelledEnding', { date: date(status.data.periodEnd) })
          : membership.isOwner
            ? t('expiredOwner')
            : t('expiredMember');
  const urgent = kind === 'pastDue' || kind === 'expired';
  const Icon = urgent ? AlertTriangle : Info;

  return (
    <div
      role="status"
      className={`mb-5 flex flex-col gap-3 rounded-2xl p-4 sm:flex-row sm:items-center ${urgent ? 'bg-error-surface text-error-text' : 'bg-info-surface text-info-text'}`}
    >
      <span className="flex flex-1 gap-3">
        <Icon className="mt-0.5 size-5 shrink-0" />
        <span className="text-[15px] font-semibold">{text}</span>
      </span>
      {membership.isOwner && (
        <Link href={`/panel/${business.slug}/configuracion/plan/`} className="shrink-0 text-[15px] font-bold underline underline-offset-2">
          {t('open')}
        </Link>
      )}
    </div>
  );
}
