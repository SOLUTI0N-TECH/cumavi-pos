'use client';

import { isApiError } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  EmptyState,
  PageHeader,
  Skeleton,
} from '@cumavi-pos/ui';
import { formatMoney } from '@cumavi-pos/ui/money';
import {
  AlertTriangle,
  ArrowLeft,
  Ban,
  CalendarPlus,
  Check,
  ChevronDown,
  Gift,
  Info,
  MessageCircle,
  Repeat,
  RotateCcw,
  SearchX,
  Wallet,
  X,
} from 'lucide-react';
import Link from 'next/link';
import { useNow, useTranslations } from 'next-intl';
import { type ReactNode, useState } from 'react';
import { toast } from 'sonner';

import { TargetHistory } from '@/features/audit/presentation/audit-view';
import { ActionDialog } from '@/shared/action-dialog';
import { LoadError } from '@/shared/list-states';
import { useCanAdmin } from '@/shared/require-permission';
import { formatPhone, whatsappUrl } from '@/shared/search';
import { addDays, INVOICE_LEAD_DAYS, isTrialEnding, type SubscriptionDetail } from '../domain/subscription';
import { InvoicesTable } from './invoices-view';
import { ChangePlanDialog, CourtesyDialog, ExtendTrialDialog, PaymentDialog } from './subscription-dialogs';
import { SubscriptionStatusPill, useDaysFrom, usePlanPrice, useSubscriptionDate } from './subscription-format';
import { useBillingSettings, usePlans, useSubscription, useSubscriptionsMutation } from './use-subscriptions';

type DialogKey = 'payment' | 'confirmReport' | 'rejectReport' | 'extend' | 'courtesy' | 'plan' | 'cancel' | 'resume' | 'void';

/** /suscripciones/[id]: plan, dates, the pending charge, the reported payment and every charge of one business. */
export function SubscriptionDetailView({ businessId }: { businessId: string }) {
  const t = useTranslations('subscriptionDetail');
  const query = useSubscription(businessId);

  return (
    <>
      <Link
        href="/suscripciones"
        className="mb-4 inline-flex items-center gap-2 text-[15px] font-semibold text-secondary hover:text-primary"
      >
        <ArrowLeft className="size-4" />
        {t('back')}
      </Link>
      {query.isPending ? (
        <div className="flex flex-col gap-4">
          <Skeleton className="h-10 w-72" />
          <Skeleton className="h-40 w-full rounded-2xl" />
          <Skeleton className="h-64 w-full rounded-2xl" />
        </div>
      ) : query.isError ? (
        isApiError(query.error) && query.error.status === 404 ? (
          <EmptyState icon={<SearchX className="size-7" />} title={t('notFoundTitle')} message={t('notFoundMessage')} />
        ) : (
          <LoadError error={query.error} onRetry={() => query.refetch()} />
        )
      ) : (
        <Detail subscription={query.data} />
      )}
    </>
  );
}

function Detail({ subscription }: { subscription: SubscriptionDetail }) {
  const t = useTranslations('subscriptionDetail');
  const can = useCanAdmin();
  const date = useSubscriptionDate();
  const price = usePlanPrice();
  const plans = usePlans();
  const [dialog, setDialog] = useState<DialogKey | null>(null);
  const close = () => setDialog(null);
  const manage = can('platform.subscriptions.manage');
  const cancelled = subscription.status === 'cancelled';
  const neverPaid = !subscription.invoices.some((invoice) => invoice.status === 'paid');
  const otherPlans = (plans.data ?? []).filter((plan) => plan.isActive && plan.id !== subscription.plan.id);

  const cancel = useSubscriptionsMutation((repository, reason: string) => repository.cancel(subscription.businessId, reason));
  const resume = useSubscriptionsMutation((repository) => repository.resume(subscription.businessId));
  const reject = useSubscriptionsMutation((repository, reason: string) => repository.rejectReport(subscription.businessId, reason));
  const voidInvoice = useSubscriptionsMutation((repository, input: { id: string; reason: string }) => repository.voidInvoice(input.id, input.reason));

  const actions = manage ? (
    <>
      {!cancelled && (
        <Button size="sm" onClick={() => setDialog('payment')}>
          <Wallet className="size-4" />
          {t('actions.recordPayment')}
        </Button>
      )}
      <DropdownMenu>
        <DropdownMenuTrigger className={buttonClasses('secondary', 'sm')}>
          {t('actions.label')}
          <ChevronDown className="size-4" />
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          {!cancelled && neverPaid && (
            <DropdownMenuItem onSelect={() => setDialog('extend')}>
              <CalendarPlus className="size-4" />
              {t('actions.extendTrial')}
            </DropdownMenuItem>
          )}
          {!cancelled && (
            <DropdownMenuItem onSelect={() => setDialog('courtesy')}>
              <Gift className="size-4" />
              {t('actions.courtesy')}
            </DropdownMenuItem>
          )}
          {otherPlans.length > 0 && (
            <DropdownMenuItem onSelect={() => setDialog('plan')}>
              <Repeat className="size-4" />
              {t('actions.changePlan')}
            </DropdownMenuItem>
          )}
          <DropdownMenuSeparator />
          {cancelled ? (
            <DropdownMenuItem onSelect={() => setDialog('resume')}>
              <RotateCcw className="size-4" />
              {t('actions.resume')}
            </DropdownMenuItem>
          ) : (
            <DropdownMenuItem destructive onSelect={() => setDialog('cancel')}>
              <Ban className="size-4" />
              {t('actions.cancel')}
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
    </>
  ) : null;

  return (
    <>
      <PageHeader
        title={subscription.businessName}
        description={
          <span className="flex flex-wrap items-center gap-2">
            <SubscriptionStatusPill status={subscription.status} />
            <Link href={`/negocios/${subscription.businessId}`} className="font-semibold text-info-text hover:underline">
              {t('viewBusiness')}
            </Link>
          </span>
        }
        actions={actions}
      />

      <StatusBanner subscription={subscription} />

      <div className="grid gap-4 lg:grid-cols-3">
        <Card>
          <CardHeader title={t('plan')} />
          <p className="text-lg font-bold">{subscription.plan.name}</p>
          <p className="text-[15px] font-semibold tabular-nums">{price(subscription.plan)}</p>
          <p className="mt-2 text-[13px] text-secondary">{t('since', { date: date(subscription.startedAt) })}</p>
        </Card>

        <Card>
          <CardHeader title={t('dates')} />
          <dl className="grid grid-cols-[auto_1fr] gap-x-4 gap-y-2 text-[15px]">
            <Row label={t('trialEndsAt')}>{date(subscription.trialEndsAt)}</Row>
            <Row label={t('paidThrough')}>{subscription.paidThrough ? date(subscription.paidThrough) : t('notPaid')}</Row>
            <Row label={t('graceEndsAt')}>{date(subscription.graceEndsAt)}</Row>
            <Row label={t('lastPayment')}>{subscription.lastPaymentAt ? date(subscription.lastPaymentAt) : t('notPaid')}</Row>
          </dl>
        </Card>

        <NextChargeCard subscription={subscription} canManage={manage} onVoid={() => setDialog('void')} />

        {subscription.paymentReport && (
          <ReportCard
            subscription={subscription}
            canManage={manage && !cancelled}
            onConfirm={() => setDialog('confirmReport')}
            onReject={() => setDialog('rejectReport')}
          />
        )}
      </div>

      <section className="mt-6" aria-label={t('invoices')}>
        <CardHeader title={t('invoices')} className="mb-3" />
        {subscription.invoices.length === 0 ? (
          <p className="text-sm text-secondary">{t('invoicesEmpty')}</p>
        ) : (
          <InvoicesTable invoices={subscription.invoices} showBusiness={false} />
        )}
      </section>

      {can('platform.audit.view') && (
        <section className="mt-6" aria-label={t('history')}>
          <CardHeader title={t('history')} className="mb-3" />
          <TargetHistory targetId={subscription.businessId} />
        </section>
      )}

      {(dialog === 'payment' || dialog === 'confirmReport') && (
        <PaymentDialog subscription={subscription} fromReport={dialog === 'confirmReport'} onClose={close} />
      )}
      {dialog === 'extend' && <ExtendTrialDialog subscription={subscription} onClose={close} />}
      {dialog === 'courtesy' && <CourtesyDialog subscription={subscription} onClose={close} />}
      {dialog === 'plan' && plans.data && <ChangePlanDialog subscription={subscription} plans={plans.data} onClose={close} />}
      <ActionDialog
        open={dialog === 'cancel'}
        onOpenChange={(open) => setDialog(open ? 'cancel' : null)}
        title={t('cancelTitle', { name: subscription.businessName })}
        message={t('cancelMessage', { date: date(subscription.periodEnd) })}
        confirmLabel={t('confirmCancel')}
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          await cancel.mutateAsync(reason);
          toast.success(t('cancelled'));
        }}
      />
      <ActionDialog
        open={dialog === 'resume'}
        onOpenChange={(open) => setDialog(open ? 'resume' : null)}
        title={t('resumeTitle', { name: subscription.businessName })}
        message={t('resumeMessage')}
        confirmLabel={t('confirmResume')}
        tone="primary"
        onConfirm={async () => {
          await resume.mutateAsync(undefined);
          toast.success(t('resumed'));
        }}
      />
      <ActionDialog
        open={dialog === 'rejectReport'}
        onOpenChange={(open) => setDialog(open ? 'rejectReport' : null)}
        title={t('report.rejectTitle')}
        message={t('report.rejectMessage')}
        confirmLabel={t('report.confirmReject')}
        tone="danger"
        requireReason
        onConfirm={async (reason) => {
          await reject.mutateAsync(reason);
          toast.success(t('report.rejected'));
        }}
      />
      {subscription.pendingInvoice && (
        <ActionDialog
          open={dialog === 'void'}
          onOpenChange={(open) => setDialog(open ? 'void' : null)}
          title={t('voidTitle', { number: subscription.pendingInvoice.number })}
          message={t('voidMessage')}
          confirmLabel={t('confirmVoid')}
          tone="danger"
          requireReason
          onConfirm={async (reason) => {
            await voidInvoice.mutateAsync({ id: subscription.pendingInvoice!.id, reason });
            toast.success(t('voided'));
          }}
        />
      )}
    </>
  );
}

/** What the status means for the business: when it ends, or that it is read-only (SUS-R3). */
function StatusBanner({ subscription }: { subscription: SubscriptionDetail }) {
  const t = useTranslations('subscriptionDetail.banners');
  const date = useSubscriptionDate();
  const daysFrom = useDaysFrom();
  const now = useNow({ updateInterval: 60_000 }).getTime();

  let tone: 'warning' | 'error' | 'info' | null = null;
  let text = '';
  if (subscription.status === 'past_due') {
    tone = 'warning';
    text = t('pastDue', { due: date(subscription.periodEnd), grace: date(subscription.graceEndsAt) });
  } else if (subscription.status === 'expired') {
    tone = 'error';
    text = t('expired', { date: date(subscription.graceEndsAt) });
  } else if (subscription.status === 'cancelled' && subscription.cancelledAt) {
    tone = 'info';
    text = [t('cancelled', { date: date(subscription.cancelledAt), until: date(subscription.periodEnd) }), subscription.cancelReason]
      .filter(Boolean)
      .join(' ');
  } else if (isTrialEnding(subscription, now) && subscription.pendingInvoice) {
    tone = 'info';
    text = t('trialEnding', { when: daysFrom(subscription.trialEndsAt), amount: formatMoney(subscription.pendingInvoice.amount) });
  }
  if (!tone) return null;

  const styles = { warning: 'bg-warning-surface text-warning-text', error: 'bg-error-surface text-error-text', info: 'bg-info-surface text-info-text' };
  const Icon = tone === 'info' ? Info : AlertTriangle;
  return (
    <div role="status" className={`mb-5 flex gap-3 rounded-2xl p-4 ${styles[tone]}`}>
      <Icon className="mt-0.5 size-5 shrink-0" />
      <span className="text-[15px] font-semibold">{text}</span>
    </div>
  );
}

function NextChargeCard({ subscription, canManage, onVoid }: { subscription: SubscriptionDetail; canManage: boolean; onVoid: () => void }) {
  const t = useTranslations('subscriptionDetail');
  const date = useSubscriptionDate();
  const settings = useBillingSettings();
  const pending = subscription.pendingInvoice;
  const whatsapp = whatsappUrl(subscription.ownerPhone);

  if (!pending) {
    return (
      <Card>
        <CardHeader title={t('nextCharge')} />
        <p className="text-[15px] text-secondary">
          {subscription.status === 'cancelled'
            ? t('nextChargeNone')
            : t('nextChargeLater', {
                date: date(addDays(subscription.periodEnd, -INVOICE_LEAD_DAYS)),
                trial: subscription.periodEnd === subscription.trialEndsAt ? 'yes' : 'no',
              })}
        </p>
      </Card>
    );
  }

  const reminder =
    whatsapp && settings.data
      ? `${whatsapp}?text=${encodeURIComponent(
          t('reminder', {
            name: subscription.ownerName.split(' ')[0] ?? subscription.ownerName,
            business: subscription.businessName,
            amount: formatMoney(pending.amount),
            date: date(pending.dueAt),
            bank: settings.data.bankName,
            account: settings.data.accountNumber,
            holder: settings.data.accountHolder,
          }),
        )}`
      : null;

  return (
    <Card>
      <CardHeader title={t('nextCharge')} />
      <p className="text-2xl font-bold tabular-nums">{formatMoney(pending.amount)}</p>
      <p className="text-[15px]">{t('chargeMonths', { number: pending.number, months: pending.periods * subscription.plan.intervalMonths })}</p>
      <p className="text-[13px] text-secondary">{t('chargePeriod', { from: date(pending.periodStart), to: date(pending.periodEnd) })}</p>
      <div className="mt-4 flex flex-wrap gap-2">
        {reminder && (
          <a href={reminder} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
            <MessageCircle className="size-4" />
            {t('remind')}
          </a>
        )}
        {canManage && (
          <Button size="sm" variant="ghost" onClick={onVoid}>
            <X className="size-4" />
            {t('void')}
          </Button>
        )}
      </div>
      {subscription.ownerPhone && <p className="mt-2 text-[13px] text-secondary">{`${subscription.ownerName} · ${formatPhone(subscription.ownerPhone)}`}</p>}
    </Card>
  );
}

/** BN30: the payment the owner reported, with the receipt, to confirm or reject. */
function ReportCard({
  subscription,
  canManage,
  onConfirm,
  onReject,
}: {
  subscription: SubscriptionDetail;
  canManage: boolean;
  onConfirm: () => void;
  onReject: () => void;
}) {
  const t = useTranslations('subscriptionDetail.report');
  const catalogs = useTranslations('catalogs.billingMethods');
  const date = useSubscriptionDate();
  const report = subscription.paymentReport!;
  const rejected = report.status === 'rejected';

  return (
    <Card className={`lg:col-span-3 ${rejected ? '' : 'border-info-text'}`}>
      <CardHeader title={rejected ? t('rejectedTitle') : t('title')} />
      <p className="text-lg font-bold">
        {t('line', { amount: formatMoney(report.amount), months: report.periods * subscription.plan.intervalMonths, method: catalogs(report.method) })}
      </p>
      {report.reference && <p className="text-[15px]">{t('reference', { reference: report.reference })}</p>}
      {report.note && <p className="mt-1 text-[15px] text-ink-soft">“{report.note}”</p>}
      <p className="mt-1 text-[13px] text-secondary">{t('by', { name: report.reportedBy, date: date(report.reportedAt) })}</p>
      {rejected && report.rejectedReason && <p className="mt-2 text-[15px] text-error-text">{t('rejectedReason', { reason: report.rejectedReason })}</p>}
      <div className="mt-4 flex flex-wrap items-center gap-2">
        {report.proofUrl ? (
          <a href={report.proofUrl} target="_blank" rel="noopener noreferrer" className={buttonClasses('secondary', 'sm')}>
            {t('proof')}
          </a>
        ) : (
          <span className="text-[13px] text-secondary">{t('noProof')}</span>
        )}
        {canManage && !rejected && (
          <>
            <Button size="sm" onClick={onConfirm}>
              <Check className="size-4" />
              {t('confirm')}
            </Button>
            <Button size="sm" variant="ghost" onClick={onReject}>
              <X className="size-4" />
              {t('reject')}
            </Button>
          </>
        )}
      </div>
    </Card>
  );
}

function Row({ label, children }: { label: string; children: ReactNode }) {
  return (
    <div className="contents">
      <dt className="text-sm font-semibold text-secondary">{label}</dt>
      <dd className="text-right font-semibold whitespace-nowrap">{children}</dd>
    </div>
  );
}
