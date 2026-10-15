'use client';

import { Button, Card, CardHeader, cn, Field, fieldMessageId, Input, Switch } from '@cumavi-pos/ui';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import type { ComponentProps } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import { type BusinessSettings, COST_UPDATE_MODES, settingsSchema } from '../domain/business-profile';
import { useBusinessSettings, useUpdateSettings } from './use-settings';

type SettingsForm = z.infer<typeof settingsSchema>;

/** Configuración → Ajustes (`business_settings`). */
export function PreferencesView() {
  const settings = useBusinessSettings();
  return (
    <RequirePermission anyOf={['business.settings']}>
      {settings.isPending ? (
        <PageSkeleton blocks={2} />
      ) : settings.isError ? (
        <LoadError error={settings.error} onRetry={() => settings.refetch()} />
      ) : (
        <PreferencesForm settings={settings.data} />
      )}
    </RequirePermission>
  );
}

function PreferencesForm({ settings }: { settings: BusinessSettings }) {
  const t = useTranslations('panel.preferences');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const update = useUpdateSettings();
  const form = useForm<SettingsForm>({ resolver: zodResolver(settingsSchema), defaultValues: settings });
  const { errors, isDirty, isSubmitting } = form.formState;

  async function submit(values: SettingsForm) {
    try {
      const saved = await update.mutateAsync(values);
      form.reset(saved);
      toast.success(common('saved'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={form.handleSubmit(submit)} noValidate>
      <Card>
        <CardHeader title={t('costTitle')} description={t('costDescription')} />
        <Controller
          control={form.control}
          name="costUpdateMode"
          render={({ field }) => (
            <div role="radiogroup" aria-label={t('costTitle')} className="grid gap-3 md:grid-cols-3">
              {COST_UPDATE_MODES.map((mode) => {
                const selected = field.value === mode;
                return (
                  <button
                    key={mode}
                    type="button"
                    role="radio"
                    aria-checked={selected}
                    onClick={() => field.onChange(mode)}
                    className={cn(
                      'flex flex-col gap-1 rounded-2xl border p-4 text-left transition-colors',
                      selected ? 'border-ink bg-surface-muted' : 'border-divider hover:border-ink-soft',
                    )}
                  >
                    <span className="flex items-center gap-2 font-semibold">
                      <span
                        aria-hidden
                        className={cn(
                          'size-4 rounded-full border-2',
                          selected ? 'border-ink bg-ink shadow-[inset_0_0_0_3px_white]' : 'border-border',
                        )}
                      />
                      {t(`costModes.${mode}.label`)}
                    </span>
                    <span className="text-[13px] text-secondary">{t(`costModes.${mode}.description`)}</span>
                  </button>
                );
              })}
            </div>
          )}
        />
      </Card>

      <Card>
        <CardHeader title={t('salesTitle')} />
        <div className="grid gap-4 md:grid-cols-2">
          <NumberField
            id="return-window"
            label={t('returnWindowDays')}
            hint={t('returnWindowHint')}
            suffix={t('days')}
            error={validationText(errors.returnWindowDays?.message)}
            {...form.register('returnWindowDays', { valueAsNumber: true })}
          />
          <NumberField
            id="low-stock"
            label={t('lowStockThreshold')}
            hint={t('lowStockHint')}
            suffix={t('units')}
            error={validationText(errors.lowStockThreshold?.message)}
            {...form.register('lowStockThreshold', { valueAsNumber: true })}
          />
        </div>
        <Controller
          control={form.control}
          name="allowSaleWithoutSession"
          render={({ field }) => (
            <Switch
              className="mt-6 border-t border-divider pt-5"
              checked={field.value}
              onCheckedChange={field.onChange}
              label={t('allowSaleWithoutSession')}
              description={t('allowSaleWithoutSessionHint')}
            />
          )}
        />
      </Card>

      <div className="flex justify-end gap-2">
        {isDirty && (
          <Button variant="ghost" onClick={() => form.reset(settings)} disabled={isSubmitting}>
            {common('discard')}
          </Button>
        )}
        <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
          {common('save')}
        </Button>
      </div>
    </form>
  );
}

function NumberField({
  id,
  label,
  hint,
  suffix,
  error,
  ...input
}: {
  id: string;
  label: string;
  hint: string;
  suffix: string;
  error?: string;
} & ComponentProps<'input'>) {
  return (
    <Field htmlFor={id} label={label} hint={hint} error={error}>
      <div className="relative">
        <Input
          id={id}
          type="number"
          inputMode="numeric"
          min={0}
          invalid={Boolean(error)}
          aria-describedby={fieldMessageId(id)}
          className="pr-24"
          {...input}
        />
        <span className="pointer-events-none absolute top-1/2 right-4 -translate-y-1/2 text-[15px] text-secondary">
          {suffix}
        </span>
      </div>
    </Field>
  );
}
