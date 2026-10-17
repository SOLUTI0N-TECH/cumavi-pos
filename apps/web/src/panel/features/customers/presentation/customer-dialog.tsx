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
  changedFields,
  type Customer,
  type CustomerForm,
  customerSchema,
  customerToForm,
  emptyCustomerForm,
  formToCustomerInput,
  inputOf,
} from '../domain/customer';
import { useCustomerMutations } from './use-customers';

/** Nuevo cliente (customer null) or Editar cliente. */
export function CustomerDialog({
  customer,
  onClose,
  onSaved,
}: {
  customer: Customer | null;
  onClose: () => void;
  onSaved?: (customer: Customer) => void;
}) {
  const t = useTranslations('panel.customers.form');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const { create, update } = useCustomerMutations();
  // The client id makes a retried create idempotent.
  const [newId] = useState(() => uuidv7());
  const form = useForm<CustomerForm, unknown, z.output<typeof customerSchema>>({
    resolver: zodResolver(customerSchema),
    defaultValues: customer ? customerToForm(customer) : emptyCustomerForm(),
  });
  const { errors, isSubmitting } = form.formState;

  async function submit(values: z.output<typeof customerSchema>) {
    const input = formToCustomerInput(values);
    try {
      const saved = customer
        ? await update.mutateAsync({
            id: customer.id,
            patch: changedFields(inputOf(customer), input),
          })
        : await create.mutateAsync({ id: newId, input });
      toast.success(customer ? t('saved') : t('created', { name: saved.name }));
      onSaved?.(saved);
      onClose();
    } catch (error) {
      if (isApiError(error) && error.code === 'customerPhoneTaken') form.setError('phone', { message: errorText(error) });
      else toast.error(errorText(error));
    }
  }

  return (
    <Dialog
      open
      onOpenChange={(open) => !open && !isSubmitting && onClose()}
      title={customer ? t('editTitle', { name: customer.name }) : t('newTitle')}
      closeLabel={common('close')}
      className="sm:w-[min(600px,calc(100vw-2rem))]"
    >
      <form className="flex flex-col gap-4" onSubmit={form.handleSubmit(submit)} noValidate>
        <TextField id="customer-name" label={t('name')} maxLength={80} autoFocus error={errors.name?.message} {...form.register('name')} />
        <div className="grid gap-4 sm:grid-cols-2">
          <TextField
            id="customer-phone"
            label={t('phone')}
            hint={t('phoneHint')}
            inputMode="tel"
            autoComplete="off"
            error={errors.phone?.message}
            {...form.register('phone')}
          />
          <TextField id="customer-email" label={t('email')} inputMode="email" autoComplete="off" error={errors.email?.message} {...form.register('email')} />
          <TextField
            id="customer-document"
            label={t('document')}
            hint={t('documentHint')}
            error={errors.documentNumber?.message}
            {...form.register('documentNumber')}
          />
          <TextField id="customer-invoice" label={t('invoiceName')} maxLength={100} error={errors.invoiceName?.message} {...form.register('invoiceName')} />
        </div>
        <TextField id="customer-address" label={t('address')} maxLength={160} error={errors.address?.message} {...form.register('address')} />
        <Field htmlFor="customer-note" label={t('note')} hint={t('noteHint')} error={validationText(errors.note?.message)}>
          <Textarea id="customer-note" rows={2} maxLength={300} aria-describedby={fieldMessageId('customer-note')} {...form.register('note')} />
        </Field>
        <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
          <Button variant="ghost" onClick={onClose} disabled={isSubmitting}>
            {common('cancel')}
          </Button>
          <Button type="submit" loading={isSubmitting}>
            {customer ? common('save') : common('create')}
          </Button>
        </div>
      </form>
    </Dialog>
  );
}
