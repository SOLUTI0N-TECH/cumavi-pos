'use client';

import { Button, buttonClasses, Card, CardHeader, Field, fieldMessageId, PageHeader, StatusPill, Switch, Textarea } from '@cumavi-pos/ui';
import { zodResolver } from '@hookform/resolvers/zod';
import { AlertTriangle, Copy, ExternalLink, ImageUp, Printer, Trash2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, useRef } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import type { Branch } from '@/panel/features/branches/domain/branch';
import { useBranches, useBranchMutations } from '@/panel/features/branches/presentation/use-branches';
import { usePaymentMethods } from '@/panel/features/payment-methods/presentation/use-payment-methods';
import { SelectField, TextField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { QrCode } from '@/panel/shared/qr-code';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import {
  formToPatch,
  type OnlineStoreForm,
  type OnlineStoreSettings,
  onlineStoreSchema,
  settingsToForm,
  storeProblems,
} from '../domain/online-store';
import { useOnlineStore, useOnlineStoreMutations, useStoreUrl } from './use-online-store';

const BANNER_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_BANNER_BYTES = 5 * 1024 * 1024;

/** Tienda en línea (N7): the store's public data, how it takes orders, its branches and its QR. */
export function OnlineStoreView() {
  const t = useTranslations('panel.onlineStore');
  const store = useOnlineStore();
  const url = useStoreUrl();

  return (
    <RequirePermission anyOf={['store.settings']}>
      <PageHeader
        title={t('title')}
        description={t('description')}
        actions={
          <a href={url} target="_blank" rel="noopener" className={buttonClasses('secondary', 'sm')}>
            <ExternalLink className="size-4" />
            {t('open')}
          </a>
        }
      />
      {store.isPending ? (
        <PageSkeleton />
      ) : store.isError ? (
        <LoadError error={store.error} onRetry={() => store.refetch()} />
      ) : (
        <StoreSettings settings={store.data} />
      )}
    </RequirePermission>
  );
}

function StoreSettings({ settings }: { settings: OnlineStoreSettings }) {
  const t = useTranslations('panel.onlineStore');
  const errorText = useErrorText();
  const { business } = useActiveBusiness();
  const branches = useBranches();
  const methods = usePaymentMethods();
  const { update } = useOnlineStoreMutations();
  const problems = storeProblems({
    settings,
    branches: branches.data ?? [],
    onlineMethods: methods.data?.filter((method) => method.isActive && method.showOnline).length ?? 1,
  });

  async function patch(changes: Parameters<typeof update.mutateAsync>[0], done: string) {
    try {
      await update.mutateAsync(changes);
      toast.success(done);
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_360px]">
      <div className="flex min-w-0 flex-col gap-5">
        {branches.data && problems.length > 0 && (
          <div role="status" className="flex flex-col gap-2 rounded-2xl bg-warning-surface px-4 py-3 text-warning-text">
            <p className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="size-4" />
              {t('problemsTitle')}
            </p>
            <ul className="list-disc pl-6 text-sm">
              {problems.map((problem) => (
                <li key={problem}>{t(`problems.${problem}`)}</li>
              ))}
            </ul>
          </div>
        )}

        <Card>
          <Switch
            checked={settings.enabled}
            onCheckedChange={(enabled) => patch({ enabled }, enabled ? t('enabledOn') : t('enabledOff'))}
            label={t('enabled')}
            description={t('enabledHint', { slug: business.slug })}
            disabled={update.isPending}
          />
        </Card>

        <PublicDataCard settings={settings} />

        <Card>
          <CardHeader title={t('ordersTitle')} />
          <div className="flex flex-col gap-5">
            <SelectField
              id="delivery-branch"
              label={t('deliveryBranch')}
              hint={t('deliveryBranchHint')}
              value={settings.deliveryBranchId ?? ''}
              disabled={update.isPending}
              onChange={(event) => patch({ deliveryBranchId: event.target.value || null }, t('saved'))}
            >
              <option value="">{t('noDelivery')}</option>
              {(branches.data ?? [])
                .filter((branch) => branch.isActive && branch.sellsOnline && branch.deliveryEnabled)
                .map((branch) => (
                  <option key={branch.id} value={branch.id}>
                    {branch.name}
                  </option>
                ))}
            </SelectField>
            <Switch
              checked={settings.acceptOrdersWhenClosed}
              onCheckedChange={(acceptOrdersWhenClosed) => patch({ acceptOrdersWhenClosed }, t('saved'))}
              label={t('acceptWhenClosed')}
              description={t('acceptWhenClosedHint')}
              disabled={update.isPending}
            />
            <Switch
              checked={settings.showOutOfStock}
              onCheckedChange={(showOutOfStock) => patch({ showOutOfStock }, t('saved'))}
              label={t('showOutOfStock')}
              description={t('showOutOfStockHint')}
              disabled={update.isPending}
            />
          </div>
        </Card>

        <OnlineBranchesCard branches={branches.data ?? []} />
      </div>

      <div className="flex min-w-0 flex-col gap-5">
        <ShareCard />
        <Card>
          <CardHeader title={t('shortcutsTitle')} />
          <ul className="flex flex-col gap-2 text-[15px]">
            <li>
              <Link href={`/panel/${business.slug}/productos/?tienda=si`} className="font-semibold text-primary hover:underline">
                {t('onlineProducts')}
              </Link>
            </li>
            <li>
              <Link href={`/panel/${business.slug}/configuracion/metodos-de-pago/`} className="font-semibold text-primary hover:underline">
                {t('onlineMethods', { count: methods.data?.filter((method) => method.isActive && method.showOnline).length ?? 0 })}
              </Link>
            </li>
            <li>
              <Link href={`/panel/${business.slug}/pedidos/`} className="font-semibold text-primary hover:underline">
                {t('ordersBoard')}
              </Link>
            </li>
          </ul>
        </Card>
      </div>
    </div>
  );
}

function PublicDataCard({ settings }: { settings: OnlineStoreSettings }) {
  const t = useTranslations('panel.onlineStore');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const { update, uploadBanner } = useOnlineStoreMutations();
  const input = useRef<HTMLInputElement>(null);
  const form = useForm<OnlineStoreForm, unknown, z.output<typeof onlineStoreSchema>>({
    resolver: zodResolver(onlineStoreSchema),
    defaultValues: settingsToForm(settings),
  });
  const { errors, isSubmitting, isDirty } = form.formState;

  async function submit(values: z.output<typeof onlineStoreSchema>) {
    try {
      const saved = await update.mutateAsync(formToPatch(values));
      form.reset(settingsToForm(saved));
      toast.success(t('saved'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  async function onBanner(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    if (!BANNER_TYPES.includes(file.type)) return void toast.error(t('bannerInvalidType'));
    if (file.size > MAX_BANNER_BYTES) return void toast.error(t('bannerTooLarge'));
    try {
      await uploadBanner.mutateAsync(file);
      toast.success(t('bannerSaved'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader title={t('publicTitle')} description={t('publicHint')} />
      <div className="mb-5 flex flex-col gap-2">
        <span className="text-sm font-semibold">{t('banner')}</span>
        {settings.bannerUrl ? (
          // Uploaded banners come from the API's storage.
          // eslint-disable-next-line @next/next/no-img-element
          <img src={settings.bannerUrl} alt={t('bannerAlt')} className="aspect-[3/1] w-full rounded-xl border border-divider object-cover" />
        ) : (
          <span className="flex aspect-[3/1] w-full items-center justify-center rounded-xl border border-dashed border-border-soft text-sm text-secondary">
            {t('noBanner')}
          </span>
        )}
        <p className="text-[13px] text-secondary">{t('bannerHint')}</p>
        <div className="flex flex-wrap gap-2">
          <Button size="sm" variant="secondary" loading={uploadBanner.isPending} onClick={() => input.current?.click()}>
            <ImageUp className="size-4" />
            {settings.bannerUrl ? t('bannerChange') : t('bannerUpload')}
          </Button>
          {settings.bannerUrl && (
            <Button size="sm" variant="ghost" loading={update.isPending} onClick={() => update.mutate({ bannerFileId: null })}>
              <Trash2 className="size-4" />
              {t('bannerRemove')}
            </Button>
          )}
        </div>
        <input ref={input} type="file" accept={BANNER_TYPES.join(',')} hidden onChange={onBanner} />
      </div>
      <form className="flex flex-col gap-4" onSubmit={form.handleSubmit(submit)} noValidate>
        <TextField id="store-tagline" label={t('tagline')} hint={t('taglineHint')} maxLength={120} error={errors.tagline?.message} {...form.register('tagline')} />
        <TextField
          id="store-whatsapp"
          label={t('whatsapp')}
          hint={t('whatsappHint')}
          inputMode="tel"
          error={errors.whatsapp?.message}
          {...form.register('whatsapp')}
        />
        <Field htmlFor="store-delivery-note" label={t('deliveryNote')} hint={t('deliveryNoteHint')} error={validationText(errors.deliveryNote?.message)}>
          <Textarea id="store-delivery-note" rows={3} maxLength={300} aria-describedby={fieldMessageId('store-delivery-note')} {...form.register('deliveryNote')} />
        </Field>
        {isDirty && (
          <div className="flex justify-end gap-2">
            <Button variant="ghost" onClick={() => form.reset()} disabled={isSubmitting}>
              {common('discard')}
            </Button>
            <Button type="submit" loading={isSubmitting}>
              {common('save')}
            </Button>
          </div>
        )}
      </form>
    </Card>
  );
}

/** ECO-R3: which branches sell online, take pickups or ship (needs branch.manage to change). */
function OnlineBranchesCard({ branches }: { branches: Branch[] }) {
  const t = useTranslations('panel.onlineStore');
  const errorText = useErrorText();
  const { business, can } = useActiveBusiness();
  const { update } = useBranchMutations();
  const editable = can('branch.manage');

  async function change(branch: Branch, patch: Partial<Pick<Branch, 'sellsOnline' | 'pickupEnabled' | 'deliveryEnabled'>>) {
    try {
      await update.mutateAsync({ id: branch.id, patch });
      toast.success(t('branchSaved', { name: branch.name }));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card>
      <CardHeader title={t('branchesTitle')} description={editable ? t('branchesHint') : t('branchesReadOnly')} />
      <ul className="flex flex-col divide-y divide-divider-soft">
        {branches
          .filter((branch) => branch.isActive)
          .map((branch) => (
            <li key={branch.id} className="flex flex-col gap-3 py-4 first:pt-0 last:pb-0">
              <div className="flex items-center justify-between gap-3">
                <span className="font-semibold">{branch.name}</span>
                <Link
                  href={`/panel/${business.slug}/configuracion/sucursales/${branch.id}/`}
                  className="text-sm font-semibold text-primary hover:underline"
                >
                  {t('hours')}
                </Link>
              </div>
              <div className="grid gap-3 sm:grid-cols-3">
                <Switch
                  checked={branch.sellsOnline}
                  onCheckedChange={(sellsOnline) => change(branch, { sellsOnline })}
                  label={<span className="text-sm">{t('sellsOnline')}</span>}
                  disabled={!editable || update.isPending}
                />
                <Switch
                  checked={branch.pickupEnabled}
                  onCheckedChange={(pickupEnabled) => change(branch, { pickupEnabled })}
                  label={<span className="text-sm">{t('pickup')}</span>}
                  disabled={!editable || !branch.sellsOnline || update.isPending}
                />
                <Switch
                  checked={branch.deliveryEnabled}
                  onCheckedChange={(deliveryEnabled) => change(branch, { deliveryEnabled })}
                  label={<span className="text-sm">{t('delivery')}</span>}
                  disabled={!editable || !branch.sellsOnline || update.isPending}
                />
              </div>
            </li>
          ))}
      </ul>
    </Card>
  );
}

function ShareCard() {
  const t = useTranslations('panel.onlineStore');
  const { business } = useActiveBusiness();
  const url = useStoreUrl();

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      toast.success(t('copied'));
    } catch {
      toast.error(t('copyFailed'));
    }
  }

  return (
    <Card>
      <CardHeader title={t('shareTitle')} description={t('shareHint')} />
      <div className="flex flex-col items-center gap-3">
        {url.startsWith('http') && <QrCode value={url} label={t('qrLabel', { url })} className="w-48 rounded-xl border border-divider" />}
        <StatusPill tone="neutral" className="max-w-full truncate">
          {url.replace(/^https?:\/\//, '')}
        </StatusPill>
        <div className="flex flex-wrap justify-center gap-2">
          <Button size="sm" variant="secondary" onClick={copy}>
            <Copy className="size-4" />
            {t('copy')}
          </Button>
          <Link href={`/panel/${business.slug}/tienda-en-linea/poster/`} className={buttonClasses('primary', 'sm')}>
            <Printer className="size-4" />
            {t('poster')}
          </Link>
        </div>
      </div>
    </Card>
  );
}
