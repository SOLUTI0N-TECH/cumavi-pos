'use client';

import { isApiError } from '@cumavi-pos/api-client';
import {
  Button,
  Card,
  CardHeader,
  Dialog,
  EmptyState,
  Field,
  fieldMessageId,
  Input,
  Select,
  StatusPill,
  Switch,
  Textarea,
} from '@cumavi-pos/ui';
import { Landmark, Pencil, Plus, QrCode, Upload } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, type FormEvent, type ReactNode, useRef, useState } from 'react';
import { toast } from 'sonner';

import { ListSkeleton, LoadError } from '@/shared/list-states';
import { useCanAdmin } from '@/shared/require-permission';
import { formatPhone } from '@/shared/search';
import { useErrorText } from '@/shared/use-error-text';
import {
  type BillingSettings,
  type BillingSettingsInput,
  type Plan,
  PLAN_INTERVALS,
  type PlanInput,
  type PlanProblems,
  validatePlan,
} from '../domain/subscription';
import { intervalKey, usePlanPrice, useSubscriptionDate } from './subscription-format';
import { useBillingSettings, usePlans, useSubscriptionsMutation } from './use-subscriptions';

const QR_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_QR_BYTES = 2 * 1024 * 1024;

/** /suscripciones/planes: plans with their trial and price, and where businesses pay Cumavi. */
export function PlansView() {
  const t = useTranslations('plans');
  const can = useCanAdmin();
  const plans = usePlans();
  const price = usePlanPrice();
  const [editing, setEditing] = useState<Plan | 'new' | null>(null);
  const canManage = can('platform.plans.manage');

  return (
    <div className="flex flex-col gap-6">
      <section aria-label={t('title')}>
        <CardHeader
          title={t('title')}
          description={canManage ? t('hint') : t('readOnly')}
          className="mb-3"
          action={
            canManage && (
              <Button size="sm" onClick={() => setEditing('new')}>
                <Plus className="size-4" />
                {t('new')}
              </Button>
            )
          }
        />
        {plans.isPending ? (
          <ListSkeleton rows={2} />
        ) : plans.isError ? (
          <LoadError error={plans.error} onRetry={() => plans.refetch()} />
        ) : (
          <ul className="grid gap-4 md:grid-cols-2">
            {plans.data.map((plan) => (
              <li key={plan.id}>
                <Card className="h-full">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex min-w-0 flex-col gap-1">
                      <span className="flex flex-wrap items-center gap-2 text-lg font-bold">
                        {plan.name}
                        {plan.isDefault && <StatusPill tone="info">{t('default')}</StatusPill>}
                        {!plan.isActive && <StatusPill tone="neutral">{t('inactive')}</StatusPill>}
                      </span>
                      <span className="text-2xl font-bold tabular-nums">{price(plan)}</span>
                    </div>
                    {canManage && (
                      <Button size="sm" variant="ghost" aria-label={t('editLabel', { name: plan.name })} onClick={() => setEditing(plan)}>
                        <Pencil className="size-4" />
                        {t('edit')}
                      </Button>
                    )}
                  </div>
                  {plan.description && <p className="mt-3 text-[15px] text-ink-soft">{plan.description}</p>}
                  <p className="mt-3 text-sm text-secondary">
                    {t('trial', { days: plan.trialDays })} · {t('subscribers', { count: plan.subscriberCount })}
                  </p>
                </Card>
              </li>
            ))}
          </ul>
        )}
      </section>

      <BillingSettingsCard canManage={canManage} />

      {editing && <PlanDialog plan={editing === 'new' ? null : editing} onClose={() => setEditing(null)} />}
    </div>
  );
}

function PlanDialog({ plan, onClose }: { plan: Plan | null; onClose: () => void }) {
  const t = useTranslations('plans.dialog');
  const common = useTranslations('common');
  const catalogs = useTranslations('catalogs.intervals');
  const errorText = useErrorText();
  const save = useSubscriptionsMutation((repository, input: PlanInput) => repository.savePlan(plan?.id ?? null, input));
  const [name, setName] = useState(plan?.name ?? '');
  const [description, setDescription] = useState(plan?.description ?? '');
  const [price, setPrice] = useState(plan ? String(plan.price) : '');
  const [intervalMonths, setIntervalMonths] = useState(plan?.intervalMonths ?? 1);
  const [trialDays, setTrialDays] = useState(String(plan?.trialDays ?? 90));
  const [isDefault, setIsDefault] = useState(plan?.isDefault ?? false);
  const [isActive, setIsActive] = useState(plan?.isActive ?? true);
  const [problems, setProblems] = useState<PlanProblems>({});
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const input: PlanInput = {
      name: name.trim(),
      description: description.trim() || null,
      price: Number(price.replace(',', '.')),
      intervalMonths,
      trialDays: Number(trialDays),
      isDefault,
      isActive,
    };
    const found = validatePlan(input);
    setProblems(found);
    if (Object.keys(found).length > 0) return setError(t('fixErrors'));
    setError(null);
    try {
      await save.mutateAsync(input);
      toast.success(t('saved'));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  const problem = (key: keyof PlanProblems) => (problems[key] ? errorText(problems[key]) : undefined);

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !save.isPending && onClose()}
      title={plan ? t('editTitle', { name: plan.name }) : t('createTitle')}
      closeLabel={common('close')}
    >
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field htmlFor="plan-name" label={t('name')} error={problem('name')}>
          <Input id="plan-name" value={name} invalid={Boolean(problems.name)} aria-describedby={fieldMessageId('plan-name')} onChange={(event) => setName(event.target.value)} autoFocus />
        </Field>
        <Field htmlFor="plan-description" label={t('description')} hint={t('descriptionHint')}>
          <Textarea id="plan-description" rows={2} value={description} aria-describedby={fieldMessageId('plan-description')} onChange={(event) => setDescription(event.target.value)} />
        </Field>
        <div className="grid gap-4 sm:grid-cols-2">
          <Field htmlFor="plan-price" label={t('price')} error={problem('price')}>
            <Input
              id="plan-price"
              inputMode="decimal"
              value={price}
              invalid={Boolean(problems.price)}
              aria-describedby={fieldMessageId('plan-price')}
              onChange={(event) => setPrice(event.target.value)}
            />
          </Field>
          <Field htmlFor="plan-interval" label={t('interval')} error={problem('intervalMonths')}>
            <Select id="plan-interval" value={intervalMonths} onChange={(event) => setIntervalMonths(Number(event.target.value))}>
              {PLAN_INTERVALS.map((months) => (
                <option key={months} value={months}>
                  {catalogs(intervalKey(months))}
                </option>
              ))}
            </Select>
          </Field>
        </div>
        <p className="-mt-2 text-[13px] text-secondary">{t('priceHint')}</p>
        <Field htmlFor="plan-trial" label={t('trialDays')} hint={t('trialDaysHint')} error={problem('trialDays')}>
          <Input
            id="plan-trial"
            inputMode="numeric"
            value={trialDays}
            invalid={Boolean(problems.trialDays)}
            aria-describedby={fieldMessageId('plan-trial')}
            onChange={(event) => setTrialDays(event.target.value.replace(/\D/g, ''))}
          />
        </Field>
        <Switch checked={isDefault} onCheckedChange={setIsDefault} label={t('isDefault')} description={t('isDefaultHint')} />
        <Switch checked={isActive} onCheckedChange={setIsActive} label={t('isActive')} description={t('isActiveHint')} />
        {error && (
          <p role="alert" className="text-[13px] text-error-text">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={save.isPending}>
            {t('save')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}

/** Bank account, QR and WhatsApp of Cumavi, as the business panel shows them. */
function BillingSettingsCard({ canManage }: { canManage: boolean }) {
  const t = useTranslations('plans.billing');
  const common = useTranslations('common');
  const errorText = useErrorText();
  const settings = useBillingSettings();
  const date = useSubscriptionDate();
  const upload = useSubscriptionsMutation((repository, file: File) => repository.uploadBillingQr(file));
  const [editing, setEditing] = useState(false);
  const fileInput = useRef<HTMLInputElement>(null);

  async function pickQr(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!QR_TYPES.includes(file.type)) return void toast.error(t('qrInvalidType'));
    if (file.size > MAX_QR_BYTES) return void toast.error(t('qrTooLarge'));
    try {
      await upload.mutateAsync(file);
      toast.success(t('qrUploaded'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader
        title={t('title')}
        description={t('hint')}
        action={
          canManage &&
          settings.data && (
            <Button size="sm" variant="secondary" onClick={() => setEditing(true)}>
              <Pencil className="size-4" />
              {t('edit')}
            </Button>
          )
        }
      />
      {settings.isPending ? (
        <ListSkeleton rows={2} />
      ) : settings.isError ? (
        isApiError(settings.error) && settings.error.status === 404 ? (
          <EmptyState icon={<Landmark className="size-7" />} title={t('title')} message={t('hint')} />
        ) : (
          <LoadError error={settings.error} onRetry={() => settings.refetch()} />
        )
      ) : (
        <div className="flex flex-col gap-5 sm:flex-row">
          <div className="flex flex-col items-start gap-2">
            {settings.data.qrImageUrl ? (
              // Uploaded QR images come from the API's storage.
              // eslint-disable-next-line @next/next/no-img-element
              <img src={settings.data.qrImageUrl} alt={t('qrAlt')} className="size-36 rounded-xl border border-divider object-contain" />
            ) : (
              <span className="flex size-36 flex-col items-center justify-center gap-2 rounded-xl border border-dashed border-border-soft p-3 text-center text-[13px] text-placeholder">
                <QrCode className="size-8" />
                {t('qrMissing')}
              </span>
            )}
            {canManage && (
              <>
                <Button size="sm" variant="ghost" loading={upload.isPending} onClick={() => fileInput.current?.click()}>
                  <Upload className="size-4" />
                  {settings.data.qrImageUrl ? t('qrChange') : t('qrUpload')}
                </Button>
                <input ref={fileInput} type="file" accept={QR_TYPES.join(',')} hidden onChange={pickQr} />
              </>
            )}
          </div>
          <dl className="grid flex-1 content-start gap-x-6 gap-y-3 sm:grid-cols-[auto_1fr]">
            <Row label={t('bankName')}>{settings.data.bankName}</Row>
            <Row label={t('accountNumber')}>
              <span className="font-semibold tabular-nums">{settings.data.accountNumber}</span>
            </Row>
            <Row label={t('accountHolder')}>{settings.data.accountHolder}</Row>
            <Row label={t('whatsapp')}>{settings.data.whatsapp ? formatPhone(settings.data.whatsapp) : common('empty')}</Row>
            <p className="text-[13px] text-placeholder sm:col-span-2">{t('updated', { date: date(settings.data.updatedAt) })}</p>
          </dl>
        </div>
      )}
      {editing && settings.data && <BillingDialog settings={settings.data} onClose={() => setEditing(false)} />}
    </Card>
  );
}

function BillingDialog({ settings, onClose }: { settings: BillingSettings; onClose: () => void }) {
  const t = useTranslations('plans.billing');
  const common = useTranslations('common');
  const errorText = useErrorText();
  const save = useSubscriptionsMutation((repository, input: BillingSettingsInput) => repository.saveBillingSettings(input));
  const [values, setValues] = useState<BillingSettingsInput>({
    bankName: settings.bankName,
    accountNumber: settings.accountNumber,
    accountHolder: settings.accountHolder,
    whatsapp: settings.whatsapp ? formatPhone(settings.whatsapp) : '',
  });
  const [error, setError] = useState<string | null>(null);
  const set = (key: keyof BillingSettingsInput) => (event: ChangeEvent<HTMLInputElement>) => setValues({ ...values, [key]: event.target.value });

  async function submit(event: FormEvent) {
    event.preventDefault();
    setError(null);
    try {
      await save.mutateAsync(values);
      toast.success(t('saved'));
      onClose();
    } catch (caught) {
      setError(errorText(caught));
    }
  }

  return (
    <Dialog open onOpenChange={(open) => !open && !save.isPending && onClose()} title={t('editTitle')} closeLabel={common('close')}>
      <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
        <Field htmlFor="billing-bank" label={t('bankName')}>
          <Input id="billing-bank" value={values.bankName} onChange={set('bankName')} autoFocus />
        </Field>
        <Field htmlFor="billing-account" label={t('accountNumber')}>
          <Input id="billing-account" inputMode="numeric" value={values.accountNumber} onChange={set('accountNumber')} />
        </Field>
        <Field htmlFor="billing-holder" label={t('accountHolder')}>
          <Input id="billing-holder" value={values.accountHolder} onChange={set('accountHolder')} />
        </Field>
        <Field htmlFor="billing-whatsapp" label={t('whatsapp')} hint={t('whatsappHint')}>
          <Input id="billing-whatsapp" inputMode="tel" value={values.whatsapp ?? ''} aria-describedby={fieldMessageId('billing-whatsapp')} onChange={set('whatsapp')} />
        </Field>
        {error && (
          <p role="alert" className="text-[13px] text-error-text">
            {error}
          </p>
        )}
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={save.isPending}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={save.isPending}>
            {t('save')}
          </Button>
        </div>
      </form>
    </Dialog>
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
