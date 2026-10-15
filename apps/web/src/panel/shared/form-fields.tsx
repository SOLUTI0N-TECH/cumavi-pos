'use client';

import { Field, fieldMessageId, Input, Select } from '@cumavi-pos/ui';
import type { ComponentProps, ReactNode } from 'react';

import { useValidationText } from './use-validation-text';

interface BaseProps {
  id: string;
  label: string;
  hint?: string;
  /** Validation code from the form (zod message) or a backend error already translated. */
  error?: string;
  className?: string;
}

/** Labelled text input wired for react-hook-form's `register`. */
export function TextField({
  id,
  label,
  hint,
  error,
  className,
  ...input
}: BaseProps & Omit<ComponentProps<'input'>, 'id' | 'className'>) {
  const validationText = useValidationText();
  return (
    <Field htmlFor={id} label={label} hint={hint} error={validationText(error)} className={className}>
      <Input id={id} invalid={Boolean(error)} aria-describedby={fieldMessageId(id)} {...input} />
    </Field>
  );
}

/** Labelled native select wired for react-hook-form's `register`. */
export function SelectField({
  id,
  label,
  hint,
  error,
  className,
  children,
  ...select
}: BaseProps & Omit<ComponentProps<'select'>, 'id' | 'className'> & { children: ReactNode }) {
  const validationText = useValidationText();
  return (
    <Field htmlFor={id} label={label} hint={hint} error={validationText(error)} className={className}>
      <Select id={id} invalid={Boolean(error)} aria-describedby={fieldMessageId(id)} {...select}>
        {children}
      </Select>
    </Field>
  );
}
