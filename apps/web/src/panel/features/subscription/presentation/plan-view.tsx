'use client';

import { Button, buttonClasses, Card, CardHeader, EmptyState, StatusPill, Table, TableBody, TableCell, TableHead, TableHeaderCell, TableRow } from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import { AlertTriangle, Check, Clock, Copy, Hourglass, Lock, MessageCircle, QrCode, Send } from 'lucide-react';
import { useNow, useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { awaitsBackend } from '@/panel/shared/config';
import { LoadError, PageSkeleton } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import { type BusinessInvoice, type BusinessSubscription, daysUntil } from '../domain/subscription';
import { ReportPaymentDialog } from './report-payment-dialog';
import { useBusinessSubscription } from './use-subscription';

const STATUS_TONES = { trialing: 'info', active: 'success', past_due: 'warning', expired: 'error', cancelled: 'neutral' } as const;

/** Configuración → Plan y suscripción (N11): only the owner, who pays. */
export function PlanView() {
  const t = useTranslations('panel.common');
  const subscription = useTranslations('panel.subscription');
  const { membership } = useActiveBusiness();
  if (awaitsBackend('subscription')) {
    return (
      <EmptyState
        icon={<Hourglass className="size-7" />}
        title={subscription('comingSoon.title')}
        message={subscription('comingSoon.message')}
      />
    );
  }
  if (!membership.isOwner) {
    return <EmptyState icon={<Lock className="size-7" />} title={t('noPermissionTitle')} message={t('noPermissionMessage')} />;
  }
  return <OwnerPlan />;
}

function OwnerPlan() {
  const query = useBusinessSubscription();
  if (query.isPending) return <PageSkeleton />;
  if (query.isError) return <LoadError error={query.error} onRetry={() => query.refetch()} />;
  return <Plan subscription={query.data} />;
}

function Plan({ subscription }: { subscription: BusinessSubscription }) {
  const t = useTranslations('panel.subscription');
  const [reporting, setReporting] = useState(false);
  const report = subscription.paymentReport;
  const canReport = report?.status !== 'pending' && subscription.status !== 'cancelled';

  return (
    <div className="flex flex-col gap-4">
      <StatusCard subscription={subscription} />
      <div className="grid gap-4 lg:grid-cols-2">
        <PlanCard subscription={subscription} />
        <PayCard subscription={subscription} canReport={canReport} onReport={() => setReporting(true)} />
      </div>
      {report && <ReportCard subscription={subscription} onReportAgain={() => setReporting(true)} />}
      <section aria-label={t('history.title')}>
        <CardHeader title={t('history.title')} className="mb-3" />
        {subscription.invoices.length === 0 ? (
          <p className="text-sm text-secondary">{t('history.empty')}</p>
        ) : (
          <InvoicesTable invoices={subscription.invoices} months={subscription.plan.intervalMonths} />
        )}
      </section>
      {reporting && <ReportPaymentDialog subscription={subscription} onClose={() => setReporting(false)} />}
    </div>
  );
}

/** What the status means today: days of trial left, paid until when, or read-only. */
function StatusCard({ subscription }: { subscription: BusinessSubscription }) {
  const t = useTranslations('panel.subscription');
  const dateTime = useDateTime();
  const now = useNow({ updateInterval: 60_000 }).getTime();
  const date = (iso: string) => dateTime(iso, { withTime: false });
  const price = t('price', { amount: formatMoney(subscription.plan.price), months: subscription.plan.intervalMonths });
  const days = Math.max(0, daysUntil(subscription.trialEndsAt, now));

  const text = {
    trialing: { title: t('status.trialing.title', { days }), message: t('status.trialing.message', { date: date(subscription.trialEndsAt), price }) },
    active: { title: t('status.active.title'), message: t('status.active.message', { date: date(subscription.periodEnd) }) },
    past_due: {
      title: t('status.past_due.title'),
      message: t('status.past_due.message', { date: date(subscription.periodEnd), grace: date(subscription.graceEndsAt) }),
    },
    expired: { title: t('status.expired.title'), message: t('status.expired.message') },
    cancelled: { title: t('status.cancelled.title'), message: t('status.cancelled.message', { date: date(subscription.periodEnd) }) },
  }[subscription.status];

  return (
    <Card className={subscription.readOnly ? 'border-error-text' : undefined}>
      <div className="flex flex-col gap-2">
        <span className="self-start">
          <StatusPill tone={STATUS_TONES[subscription.status]}>{t(`statusLabel.${subscription.status}`)}</StatusPill>
        </span>
        <h2 className="text-xl font-bold">{text.title}</h2>
        <p className="text-[15px] text-ink-soft">{text.message}</p>
      </div>
    </Card>
  );
}

function PlanCard({ subscription }: { subscription: BusinessSubscription }) {
  const t = useTranslations('panel.subscription');
  const features = ['app', 'panel', 'store', 'branches', 'team', 'reports'] as const;
  return (
    <Card>
      <CardHeader title={t('plan.title')} />
      <p className="text-lg font-bold">{subscription.plan.name}</p>
      <p className="text-2xl font-bold tabular-nums">
        {t('price', { amount: formatMoney(subscription.plan.price), months: subscription.plan.intervalMonths })}
      </p>
      {subscription.plan.description && <p className="mt-2 text-[15px] text-ink-soft">{subscription.plan.description}</p>}
      <ul className="mt-4 flex flex-col gap-2">
        {features.map((feature) => (
          <li key={feature} className="flex items-start gap-2 text-[15px]">
            <Check className="mt-0.5 size-4 shrink-0 text-success-text" />
            {t(`plan.features.${feature}`)}
          </li>
        ))}
      </ul>
    </Card>
  );
}

/** What is owed and how to pay Cumavi: QR, bank account, WhatsApp; then "Informar pago". */
function PayCard({ subscription, canReport, onReport }: { subscription: BusinessSubscription; canReport: boolean; onReport: () => void }) {
  const t = useTranslations('panel.subscription.pay');
  const { business } = useActiveBusiness();
  const dateTime = useDateTime();
  const date = (iso: string) => dateTime(iso, { withTime: false });
  const pending = subscription.pendingInvoice;
  const { instructions } = subscription;
  const whatsappDigits = instructions.whatsapp?.replace(/\D/g, '');
  const whatsapp = whatsappDigits
    ? `https://wa.me/${whatsappDigits}?text=${encodeURIComponent(
        pending
          ? t('whatsappCharge', { business: business.name, number: pending.number, amount: formatMoney(pending.amount) })
          : t('whatsappGeneral', { business: business.name }),
      )}`
    : null;

  async function copyAccount() {
    try {
      await navigator.clipboard.writeText(instructions.accountNumber);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  return (
    <Card>
      <CardHeader title={pending ? t('title') : t('titleNoCharge')} />
      {pending ? (
        <>
          <p className="text-2xl font-bold tabular-nums">{formatMoney(pending.amount)}</p>
          <p className="text-[15px]">{t('due', { date: date(pending.dueAt), number: pending.number })}</p>
          <p className="text-[13px] text-secondary">{t('covers', { from: date(pending.periodStart), to: date(pending.periodEnd) })}</p>
        </>
      ) : (
        <p className="text-[15px] text-secondary">{t('noCharge', { date: date(subscription.periodEnd) })}</p>
      )}

      <div className="mt-5 flex flex-col gap-4 rounded-2xl bg-surface-muted p-4 sm:flex-row">
        {instructions.qrImageUrl ? (
          // The QR image comes from the API's storage.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={instructions.qrImageUrl} alt={t('qrAlt')} className="size-36 shrink-0 rounded-xl border border-divider bg-surface object-contain" />
        ) : (
          <span className="flex size-36 shrink-0 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-soft bg-surface p-3 text-center text-[13px] text-placeholder">
            <QrCode className="size-8" />
            {t('qrMissing')}
          </span>
        )}
        <dl className="flex min-w-0 flex-col gap-2 text-[15px]">
          <div>
            <dt className="text-[13px] font-semibold text-secondary">{t('bank')}</dt>
            <dd>{instructions.bankName}</dd>
          </div>
          <div>
            <dt className="text-[13px] font-semibold text-secondary">{t('account')}</dt>
            <dd className="flex items-center gap-2">
              <span className="font-semibold tabular-nums">{instructions.accountNumber}</span>
              <button
                type="button"
                onClick={copyAccount}
                aria-label={t('copy')}
                className="flex size-8 items-center justify-center rounded-full text-secondary hover:bg-surface hover:text-primary"
              >
                <Copy className="size-4" />
              </button>
            </dd>
          </div>
          <div>
            <dt className="text-[13px] font-semibold text-secondary">{t('holder')}</dt>
            <dd>{instructions.accountHolder}</dd>
          </div>
        </dl>
      </div>

      <p className="mt-4 text-[13px] text-secondary">{t('steps')}</p>
      <div className="mt-3 flex flex-wrap gap-2">
        {canReport && (
          <Button size="sm" onClick={onReport}>
            <Send className="size-4" />
            {pending ? t('report') : t('reportAdvance')}
          </Button>
        )}
        {whatsapp && (
          <a href={whatsapp} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
            <MessageCircle className="size-4" />
            {t('whatsapp')}
          </a>
        )}
      </div>
    </Card>
  );
}

/** The payment the owner reported: waiting for Cumavi, or rejected with the reason. */
function ReportCard({ subscription, onReportAgain }: { subscription: BusinessSubscription; onReportAgain: () => void }) {
  const t = useTranslations('panel.subscription.report');
  const methods = useTranslations('panel.subscription.methods');
  const dateTime = useDateTime();
  const report = subscription.paymentReport!;
  const rejected = report.status === 'rejected';
  const Icon = rejected ? AlertTriangle : Clock;

  return (
    <div role="status" className={`flex gap-3 rounded-2xl p-4 ${rejected ? 'bg-error-surface text-error-text' : 'bg-info-surface text-info-text'}`}>
      <Icon className="mt-0.5 size-5 shrink-0" />
      <div className="flex flex-col gap-1">
        <span className="font-semibold">
          {rejected
            ? t('rejected', { amount: formatMoney(report.amount) })
            : t('pending', { amount: formatMoney(report.amount), date: dateTime(report.reportedAt) })}
        </span>
        <span className="text-[15px]">
          {[methods(report.method), report.reference, t('months', { months: report.periods * subscription.plan.intervalMonths })]
            .filter(Boolean)
            .join(' · ')}
        </span>
        {rejected && report.rejectedReason && <span className="text-[15px]">{t('reason', { reason: report.rejectedReason })}</span>}
        {rejected && (
          <Button size="sm" variant="secondary" className="mt-2 self-start" onClick={onReportAgain}>
            {t('again')}
          </Button>
        )}
      </div>
    </div>
  );
}

function InvoicesTable({ invoices, months }: { invoices: BusinessInvoice[]; months: number }) {
  const t = useTranslations('panel.subscription.history');
  const methods = useTranslations('panel.subscription.methods');
  const dateTime = useDateTime();
  const date = (iso: string) => dateTime(iso, { withTime: false });
  const now = useNow({ updateInterval: 60_000 }).getTime();

  const status = (invoice: BusinessInvoice) => {
    if (invoice.status === 'paid') {
      return invoice.method === 'courtesy' ? <StatusPill tone="info">{t('courtesy')}</StatusPill> : <StatusPill tone="success">{t('paid')}</StatusPill>;
    }
    return Date.parse(invoice.dueAt) <= now ? <StatusPill tone="error">{t('overdue')}</StatusPill> : <StatusPill tone="warning">{t('pending')}</StatusPill>;
  };

  return (
    <Table>
      <TableHead>
        <tr>
          <TableHeaderCell>{t('number')}</TableHeaderCell>
          <TableHeaderCell>{t('period')}</TableHeaderCell>
          <TableHeaderCell className="text-right">{t('amount')}</TableHeaderCell>
          <TableHeaderCell>{t('status')}</TableHeaderCell>
        </tr>
      </TableHead>
      <TableBody>
        {invoices.map((invoice) => (
          <TableRow key={invoice.id}>
            <TableCell className="font-semibold whitespace-nowrap">{invoice.number}</TableCell>
            <TableCell>
              <span className="block whitespace-nowrap">{t('range', { from: date(invoice.periodStart), to: date(invoice.periodEnd) })}</span>
              <span className="text-[13px] text-secondary">{t('months', { months: invoice.periods * months })}</span>
            </TableCell>
            <TableCell className="text-right font-semibold whitespace-nowrap tabular-nums">{formatMoney(invoice.amount)}</TableCell>
            <TableCell>
              {status(invoice)}
              <span className="mt-1 block text-[13px] text-secondary">
                {invoice.status === 'paid' && invoice.paidAt
                  ? t('paidOn', { date: date(invoice.paidAt), method: methods(invoice.method ?? 'qr') })
                  : t('dueOn', { date: date(invoice.dueAt) })}
              </span>
            </TableCell>
          </TableRow>
        ))}
      </TableBody>
    </Table>
  );
}
