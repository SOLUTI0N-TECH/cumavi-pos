'use client';

import { DEPARTMENTS } from '@cumavi-pos/api-client';
import { useTranslations } from 'next-intl';
import type { UseFormReturn } from 'react-hook-form';
import type { z } from 'zod';

import { SelectField, TextField } from '@/panel/shared/form-fields';
import type { BranchForm, branchSchema } from '../domain/branch';

export type BranchFormApi = UseFormReturn<BranchForm, unknown, z.output<typeof branchSchema>>;

/** Fields of a branch, shared by "Nueva sucursal" and the branch's data card. */
export function BranchFields({
  form,
  suggestedCode,
  disabled = false,
}: {
  form: BranchFormApi;
  suggestedCode: string;
  disabled?: boolean;
}) {
  const t = useTranslations('panel.branches.fields');
  const catalogs = useTranslations('panel.catalogs');
  const errors = form.formState.errors;

  return (
    <fieldset disabled={disabled} className="grid gap-4 sm:grid-cols-2">
      <TextField id="branch-name" label={t('name')} error={errors.name?.message} {...form.register('name')} />
      <TextField
        id="branch-code"
        label={t('code')}
        hint={t('codeHint', { code: suggestedCode })}
        placeholder={suggestedCode}
        autoCapitalize="characters"
        maxLength={6}
        error={errors.code?.message}
        {...form.register('code')}
      />
      <SelectField
        id="branch-department"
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
      <TextField id="branch-city" label={t('city')} error={errors.city?.message} {...form.register('city')} />
      <TextField id="branch-zone" label={t('zone')} error={errors.zone?.message} {...form.register('zone')} />
      <TextField
        id="branch-address"
        label={t('address')}
        error={errors.address?.message}
        autoComplete="street-address"
        {...form.register('address')}
      />
      <TextField
        id="branch-phone"
        label={t('phone')}
        type="tel"
        inputMode="tel"
        error={errors.phone?.message}
        {...form.register('phone')}
      />
      <TextField
        id="branch-whatsapp"
        label={t('whatsapp')}
        hint={t('whatsappHint')}
        type="tel"
        inputMode="tel"
        error={errors.whatsapp?.message}
        {...form.register('whatsapp')}
      />
    </fieldset>
  );
}
