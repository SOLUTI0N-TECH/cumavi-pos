'use client';

import { BUSINESS_TYPES, DEPARTMENTS, isApiError } from '@cumavi-pos/api-client';
import { Avatar, Button, Card, CardHeader } from '@cumavi-pos/ui';
import { zodResolver } from '@hookform/resolvers/zod';
import { ImageUp, Trash2 } from 'lucide-react';
import Image from 'next/image';
import { useTranslations } from 'next-intl';
import { type ChangeEvent, useRef } from 'react';
import { useForm, useWatch } from 'react-hook-form';
import { toast } from 'sonner';

import { SelectField, TextField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import {
  type BusinessProfile,
  logoProblem,
  type ProfileForm,
  profilePatch,
  profileSchema,
  profileToForm,
  slugify,
} from '../domain/business-profile';
import { useBusinessProfile, useUpdateProfile, useUploadLogo } from './use-settings';

/** Configuración → Negocio: logo and profile (NEG-R1, NEG-R2). */
export function BusinessProfileView() {
  const profile = useBusinessProfile();
  return (
    <RequirePermission anyOf={['business.update']}>
      {profile.isPending ? (
        <PageSkeleton blocks={2} />
      ) : profile.isError ? (
        <LoadError error={profile.error} onRetry={() => profile.refetch()} />
      ) : (
        <div className="grid gap-4 lg:grid-cols-[320px_1fr]">
          <LogoCard profile={profile.data} />
          <ProfileCard key={profile.data.slug} profile={profile.data} />
        </div>
      )}
    </RequirePermission>
  );
}

function LogoCard({ profile }: { profile: BusinessProfile }) {
  const t = useTranslations('panel.business');
  const errorText = useErrorText();
  const upload = useUploadLogo();
  const update = useUpdateProfile();
  const input = useRef<HTMLInputElement>(null);
  const busy = upload.isPending || update.isPending;

  async function onFile(event: ChangeEvent<HTMLInputElement>) {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    const problem = logoProblem(file);
    if (problem) {
      toast.error(errorText(problem));
      return;
    }
    try {
      const uploaded = await upload.mutateAsync(file);
      await update.mutateAsync({ logoFileId: uploaded.id });
      toast.success(t('logoUpdated'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  async function removeLogo() {
    try {
      await update.mutateAsync({ logoFileId: null });
      toast.success(t('logoRemoved'));
    } catch (error) {
      toast.error(errorText(error));
    }
  }

  return (
    <Card className="flex flex-col items-center gap-4 text-center">
      <CardHeader title={t('logoTitle')} className="mb-0 self-stretch text-left" />
      {profile.logoUrl ? (
        <div className="relative size-28 overflow-hidden rounded-3xl border border-divider bg-surface-muted">
          <Image src={profile.logoUrl} alt={profile.name} fill unoptimized className="object-cover" />
        </div>
      ) : (
        <Avatar name={profile.name} className="size-28 rounded-3xl text-3xl" />
      )}
      <p className="text-[13px] text-secondary">{t('logoHint')}</p>
      <input ref={input} type="file" accept="image/jpeg,image/png,image/webp" hidden onChange={onFile} />
      <div className="flex flex-wrap justify-center gap-2">
        <Button size="sm" variant="secondary" loading={busy} onClick={() => input.current?.click()}>
          <ImageUp className="size-4" />
          {t('logoChange')}
        </Button>
        {profile.logoUrl && (
          <Button size="sm" variant="ghost" disabled={busy} onClick={removeLogo}>
            <Trash2 className="size-4" />
            {t('logoRemove')}
          </Button>
        )}
      </div>
    </Card>
  );
}

function ProfileCard({ profile }: { profile: BusinessProfile }) {
  const t = useTranslations('panel.business');
  const common = useTranslations('panel.common');
  const catalogs = useTranslations('panel.catalogs');
  const errorText = useErrorText();
  const update = useUpdateProfile();
  const form = useForm<ProfileForm>({ resolver: zodResolver(profileSchema), defaultValues: profileToForm(profile) });
  const { errors, isDirty, isSubmitting } = form.formState;
  const name = useWatch({ control: form.control, name: 'name' });
  const slug = useWatch({ control: form.control, name: 'slug' });
  const suggestion = slugify(name ?? '');
  // The store lives on this same origin (docs/paneles/README.md §2).
  const storeUrl = `${window.location.origin}/${slug}`;

  async function submit(values: ProfileForm) {
    const patch = profilePatch(profile, values);
    if (Object.keys(patch).length === 0) return;
    try {
      const saved = await update.mutateAsync(patch);
      toast.success(common('saved'));
      // A new slug moves the panel to /panel/<new-slug> (ActiveBusinessProvider).
      form.reset(profileToForm(saved));
    } catch (error) {
      if (isApiError(error) && (error.code === 'slugTaken' || error.code === 'slugReserved')) {
        form.setError('slug', { message: errorText(error) });
      } else {
        toast.error(errorText(error));
      }
    }
  }

  return (
    <Card>
      <CardHeader title={t('dataTitle')} />
      <form className="grid gap-4 sm:grid-cols-2" onSubmit={form.handleSubmit(submit)} noValidate>
        <TextField
          id="business-name"
          label={t('name')}
          error={errors.name?.message}
          className="sm:col-span-2"
          autoComplete="organization"
          {...form.register('name')}
        />
        <SelectField id="business-type" label={t('type')} error={errors.type?.message} {...form.register('type')}>
          {BUSINESS_TYPES.map((type) => (
            <option key={type} value={type}>
              {catalogs(`businessTypes.${type}`)}
            </option>
          ))}
        </SelectField>
        <TextField
          id="business-tax-id"
          label={t('taxId')}
          hint={t('taxIdHint')}
          inputMode="numeric"
          error={errors.taxId?.message}
          {...form.register('taxId')}
        />
        <SelectField
          id="business-department"
          label={t('department')}
          error={errors.department?.message}
          {...form.register('department')}
        >
          {DEPARTMENTS.map((department) => (
            <option key={department} value={department}>
              {catalogs(`departments.${department}`)}
            </option>
          ))}
        </SelectField>
        <TextField id="business-city" label={t('city')} error={errors.city?.message} {...form.register('city')} />
        <div className="flex flex-col gap-2 sm:col-span-2">
          <TextField
            id="business-slug"
            label={t('slug')}
            hint={errors.slug ? undefined : t('slugHint')}
            error={errors.slug?.message}
            autoCapitalize="none"
            spellCheck={false}
            {...form.register('slug')}
          />
          <div className="flex flex-wrap items-center gap-3 text-[13px] text-secondary">
            <span className="truncate">{t('storeUrl', { url: storeUrl })}</span>
            {suggestion && suggestion !== slug && (
              <button
                type="button"
                className="font-semibold text-info-text hover:underline"
                onClick={() => form.setValue('slug', suggestion, { shouldDirty: true, shouldValidate: true })}
              >
                {t('slugSuggest', { slug: suggestion })}
              </button>
            )}
          </div>
        </div>
        <div className="flex flex-wrap justify-end gap-2 sm:col-span-2">
          {isDirty && (
            <Button variant="ghost" onClick={() => form.reset(profileToForm(profile))} disabled={isSubmitting}>
              {common('discard')}
            </Button>
          )}
          <Button type="submit" loading={isSubmitting} disabled={!isDirty}>
            {common('save')}
          </Button>
        </div>
      </form>
    </Card>
  );
}
