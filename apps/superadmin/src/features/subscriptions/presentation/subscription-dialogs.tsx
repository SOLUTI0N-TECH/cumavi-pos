'use client';

import { Button, Chip, Dialog, Field, fieldMessageId, Input, Select, Textarea } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { useNow, useTranslations } from 'next-intl';
import { type FormEvent, type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { MIN_REASON_LENGTH } from '@/features/businesses/domain/admin-business';
import { useErrorText } from '@/shared/use-error-text';
import {
  addDays,
  addMonths,
  BILLING_METHODS,
  type BillingMethod,
  COURTESY_PERIODS,
  EXTEND_TRIAL_DAYS,
  nextPeriodStart,
  paidAtFromDate,
  PAYMENT_PERIODS,
  type PaymentInput,
  paymentProblem,
  type Plan,
  reasonProblem,
  REFERENCE_MAX,
  type SubscriptionDetail,
} from '../domain/subscription';
import { useSubscriptionDate } from './subscription-format';
import { useSubscriptionsMutation } from './use-subscriptions';

const BOLIVIA_OFFSET = 4 * 60 * 60 * 1000;
const todayInBolivia = (now: number) => new Date(now - BOLIVIA_OFFSET).toISOString().slice(0, 10);

/**
 * Registers a payment, or confirms the one the business reported (prefilled).
 * Paying the same periods as the pending charge pays it; other periods replace it.
 */
export function PaymentDialog({ subscription, fromReport, onClose }: { subscription: SubscriptionDetail; fromReport: boolean; onClose: () => void }) {
  const t = useTranslations('subscriptionDetail.paymentDialog');
  const catalogs = useTranslations('catalogs.billingMethods');
  const errorText = useErrorText();
  const date = useSubscriptionDate();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  const report = fromReport ? subscription.paymentReport : null;
  const pending = subscription.pendingInvoice;
  const [periods, setPeriods] = useState<number>(report?.periods ?? pending?.periods ?? 1);
  const [method, setMethod] = useState<BillingMethod>(report?.method ?? 'qr');
  const [reference, setReference] = useState(report?.reference ?? '');
  // A reported payment is dated when the business reported it.
  const [day, setDay] = useState(todayInBolivia(report ? Date.parse(report.reportedAt) : now));
  const [error, setError] = useState<string | null>(null);
  const record = useSubscriptionsMutation((repository, input: PaymentInput) => repository.recordPayment(subscription.businessId, input));

  const paidAt = day ? paidAtFromDate(day, now) : '';
  const start = paidAt ? nextPeriodStart(subscription, Date.parse(paidAt)) : subscription.periodEnd;
  const amountOf = (count: number) => (pending && pending.periods === count ? pending.amount : subscription.plan.price * count);
  const months = periods * subscription.plan.intervalMonths;

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input: PaymentInput = { periods, method, reference: reference.trim() || null, paidAt, reportId: report?.id ?? null };
    const problem = paymentProblem(input, now);
    if (problem) return setError(errorText(problem));
    setError(null);
    try {
      await record.mutateAsync(input);
      toast.success(t('saved'));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <FormDialog title={report ? t('confirmTitle') : t('title')} busy={record.isPending} error={error} submitLabel={t('save')} onSubmit={submit} onClose={onClose}>
      <Field htmlFor="payment-periods" label={t('periods')}>
        <Select id="payment-periods" value={periods} onChange={(event) => setPeriods(Number(event.target.value))}>
          {PAYMENT_PERIODS.map((count) => (
            <option key={count} value={count}>
              {t('periodOption', { months: count * subscription.plan.intervalMonths, amount: formatMoney(amountOf(count)) })}
            </option>
          ))}
        </Select>
      </Field>
      <p className="-mt-2 text-[13px] text-secondary">
        {[
          t('covers', { from: date(start), to: date(addMonths(start, months)) }),
          pending && (pending.periods === periods ? t('pendingNote', { number: pending.number }) : t('replacesNote', { number: pending.number, months })),
        ]
          .filter(Boolean)
          .join(' ')}
      </p>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field htmlFor="payment-method" label={t('method')}>
          <Select id="payment-method" value={method} onChange={(event) => setMethod(event.target.value as BillingMethod)}>
            {BILLING_METHODS.map((value) => (
              <option key={value} value={value}>
                {catalogs(value)}
              </option>
            ))}
          </Select>
        </Field>
        <Field htmlFor="payment-date" label={t('paidAt')}>
          <Input id="payment-date" type="date" max={todayInBolivia(now)} value={day} onChange={(event) => setDay(event.target.value)} />
        </Field>
      </div>
      <Field htmlFor="payment-reference" label={t('reference')} hint={t('referenceHint')}>
        <Input
          id="payment-reference"
          maxLength={REFERENCE_MAX}
          autoComplete="off"
          value={reference}
          aria-describedby={fieldMessageId('payment-reference')}
          onChange={(event) => setReference(event.target.value)}
        />
      </Field>
    </FormDialog>
  );
}

/** More free days for a business that did not pay yet. */
export function ExtendTrialDialog({ subscription, onClose }: { subscription: SubscriptionDetail; onClose: () => void }) {
  const t = useTranslations('subscriptionDetail.extendDialog');
  const date = useSubscriptionDate();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  const [days, setDays] = useState<number>(EXTEND_TRIAL_DAYS[1]);
  const extend = useSubscriptionsMutation((repository, input: { days: number; reason: string }) =>
    repository.extendTrial(subscription.businessId, input.days, input.reason),
  );
  const base = Date.parse(subscription.trialEndsAt) > now ? subscription.trialEndsAt : new Date(now).toISOString();

  return (
    <ReasonDialog
      title={t('title')}
      message={t('message', { date: date(subscription.trialEndsAt) })}
      submitLabel={t('save')}
      busy={extend.isPending}
      onClose={onClose}
      onSubmit={async (reason) => {
        await extend.mutateAsync({ days, reason });
        toast.success(t('saved'));
      }}
    >
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('days')}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('days')}>
          {EXTEND_TRIAL_DAYS.map((value) => (
            <Chip key={value} selected={days === value} onClick={() => setDays(value)}>
              {t('daysOption', { days: value })}
            </Chip>
          ))}
        </div>
        <p className="text-[13px] text-secondary">{t('newDate', { date: date(addDays(base, days)) })}</p>
      </div>
    </ReasonDialog>
  );
}

/** Free periods after the paid time, recorded as a charge of Bs 0. */
export function CourtesyDialog({ subscription, onClose }: { subscription: SubscriptionDetail; onClose: () => void }) {
  const t = useTranslations('subscriptionDetail.courtesyDialog');
  const date = useSubscriptionDate();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  const [periods, setPeriods] = useState<number>(COURTESY_PERIODS[0]);
  const grant = useSubscriptionsMutation((repository, input: { periods: number; reason: string }) =>
    repository.grantCourtesy(subscription.businessId, input.periods, input.reason),
  );
  const start = nextPeriodStart(subscription, now);
  const months = periods * subscription.plan.intervalMonths;

  return (
    <ReasonDialog
      title={t('title')}
      message={t('message')}
      submitLabel={t('save')}
      busy={grant.isPending}
      onClose={onClose}
      onSubmit={async (reason) => {
        await grant.mutateAsync({ periods, reason });
        toast.success(t('saved'));
      }}
    >
      <div className="flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('periods')}</span>
        <div className="flex flex-wrap gap-2" role="group" aria-label={t('periods')}>
          {COURTESY_PERIODS.map((value) => (
            <Chip key={value} selected={periods === value} onClick={() => setPeriods(value)}>
              {t('periodOption', { months: value * subscription.plan.intervalMonths })}
            </Chip>
          ))}
        </div>
        <p className="text-[13px] text-secondary">{t('covers', { from: date(start), to: date(addMonths(start, months)) })}</p>
      </div>
    </ReasonDialog>
  );
}

export function ChangePlanDialog({ subscription, plans, onClose }: { subscription: SubscriptionDetail; plans: Plan[]; onClose: () => void }) {
  const t = useTranslations('subscriptionDetail.planDialog');
  const errorText = useErrorText();
  const [planId, setPlanId] = useState(subscription.plan.id);
  const [error, setError] = useState<string | null>(null);
  const change = useSubscriptionsMutation((repository, id: string) => repository.changePlan(subscription.businessId, id));

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await change.mutateAsync(planId);
      toast.success(t('saved'));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <FormDialog title={t('title')} busy={change.isPending} error={error} submitLabel={t('save')} onSubmit={submit} onClose={onClose}>
      <p className="text-[15px] text-secondary">{t('message')}</p>
      <Field htmlFor="subscription-plan" label={t('plan')}>
        <Select id="subscription-plan" value={planId} onChange={(event) => setPlanId(event.target.value)}>
          {plans
            .filter((plan) => plan.isActive || plan.id === subscription.plan.id)
            .map((plan) => (
              <option key={plan.id} value={plan.id}>
                {plan.name} · {formatMoney(plan.price)}
              </option>
            ))}
        </Select>
      </Field>
    </FormDialog>
  );
}

/** A dialog with options plus the reason that goes to the audit log (ADM-R2). */
function ReasonDialog({
  title,
  message,
  submitLabel,
  busy,
  onClose,
  onSubmit,
  children,
}: {
  title: string;
  message: string;
  submitLabel: string;
  busy: boolean;
  onClose: () => void;
  onSubmit: (reason: string) => Promise<void>;
  children: ReactNode;
}) {
  const common = useTranslations('common');
  const errorText = useErrorText();
  const [reason, setReason] = useState('');
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (reasonProblem(reason)) return setError(common('reasonTooShort', { min: MIN_REASON_LENGTH }));
    setError(null);
    try {
      await onSubmit(reason.trim());
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <FormDialog title={title} busy={busy} error={null} submitLabel={submitLabel} onSubmit={submit} onClose={onClose}>
      <p className="text-[15px] text-secondary">{message}</p>
      {children}
      <Field htmlFor="subscription-reason" label={common('reasonLabel')} hint={common('reasonHint', { min: MIN_REASON_LENGTH })} error={error ?? undefined}>
        <Textarea
          id="subscription-reason"
          value={reason}
          invalid={Boolean(error)}
          aria-describedby={fieldMessageId('subscription-reason')}
          onChange={(event) => setReason(event.target.value)}
        />
      </Field>
    </FormDialog>
  );
}

function FormDialog({
  title,
  busy,
  error,
  submitLabel,
  onSubmit,
  onClose,
  children,
}: {
  title: string;
  busy: boolean;
  error: string | null;
  submitLabel: string;
  onSubmit: (event: FormEvent) => void;
  onClose: () => void;
  children: ReactNode;
}) {
  const common = useTranslations('common');
  return (
    <Dialog open onOpenChange={(open) => !open && !busy && onClose()} title={title} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={onSubmit} noValidate>
        {children}
        {error && (
          <p role="alert" className="text-[13px] text-error-text">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={busy}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={busy}>
            {submitLabel}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
