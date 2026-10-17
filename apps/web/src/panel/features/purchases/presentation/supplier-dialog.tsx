'use client';

import { isApiError, uuidv7 } from '@cumavi-pos/api-client';
import { Button, Dialog, Field, fieldMessageId, Textarea } from '@cumavi-pos/ui';
import { zodResolver } from '@hookform/resolvers/zod';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { toast } from 'sonner';
import type { z } from 'zod';

import { TextField } from '@/panel/shared/form-fields';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import {
  changedSupplierFields,
  emptySupplierForm,
  formToSupplierInput,
  type Supplier,
  type SupplierForm,
  supplierSchema,
  supplierToForm,
} from '../domain/supplier';
import { useSupplierMutations } from './use-purchases';

/** Nuevo proveedor (supplier null) or Editar proveedor. */
export function SupplierDialog({
  supplier,
  onClose,
  onSaved,
}: {
  supplier: Supplier | null;
  onClose: () => void;
  onSaved?: (supplier: Supplier) => void;
}) {
  const t = useTranslations('panel.purchases.supplierForm');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const { create, update } = useSupplierMutations();
  // The client id makes a retried create idempotent.
  const [newId] = useState(() => uuidv7());
  const form = useForm<SupplierForm, unknown, z.output<typeof supplierSchema>>({
    resolver: zodResolver(supplierSchema),
    defaultValues: supplier ? supplierToForm(supplier) : emptySupplierForm(),
  });
  const { errors, isSubmitting } = form.formState;

  async function submit(values: z.output<typeof supplierSchema>) {
    const input = formToSupplierInput(values);
    try {
      const saved = supplier
        ? await update.mutateAsync({ id: supplier.id, patch: changedSupplierFields(supplier, input) })
        : await create.mutateAsync({ id: newId, input });
      toast.success(supplier ? t('saved', { name: saved.name }) : t('created', { name: saved.name }));
      onSaved?.(saved);
      onClose();
    } catch (error) {
      if (isApiError(error) && (error.code === 'supplierNameTaken' || error.code === 'supplierNameInvalid')) {
        form.setError('name', { message: errorText(error) });
      } else {
        toast.error(errorText(error));
      }
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !isSubmitting && onClose()}
      title={supplier ? t('editTitle', { name: supplier.name }) : t('newTitle')}
      closeLabel={common('close')}
      className="sm:w-[min(600px,calc(100vw-2rem))]"
    >
      <form className="flex flex-col gap-4" onSubmit={form.handleSubmit(submit)} noValidate>
        <TextField id="supplier-name" label={t('name')} maxLength={80} autoFocus error={errors.name?.message} {...form.register('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField id="supplier-tax-id" label={t('taxId')} inputMode="numeric" error={errors.taxId?.message} {...form.register('taxId')} />
          <TextField id="supplier-contact" label={t('contactName')} maxLength={80} error={errors.contactName?.message} {...form.register('contactName')} />
          <TextField
            id="supplier-phone"
            label={t('phone')}
            hint={t('phoneHint')}
            inputMode="tel"
            autoComplete="off"
            error={errors.phone?.message}
            {...form.register('phone')}
          />
          <TextField id="supplier-email" label={t('email')} inputMode="email" autoComplete="off" error={errors.email?.message} {...form.register('email')} />
        </div>
        <TextField id="supplier-address" label={t('address')} maxLength={160} error={errors.address?.message} {...form.register('address')} />
        <Field htmlFor="supplier-note" label={t('note')} hint={t('noteHint')} error={validationText(errors.note?.message)}>
          <Textarea id="supplier-note" rows={2} maxLength={300} aria-describedby={fieldMessageId('supplier-note')} {...form.register('note')} />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {supplier ? common('save') : common('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
