'use client';

import { Button, Field, fieldMessageId, Input } from '@cumavi-pos/ui';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { PanelBrand } from '@/panel/shared/shell/panel-brand';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import { type PasswordChangeProblem, passwordChangeProblem } from '../domain/password';
import { useSession } from './session-provider';

/** Shown instead of the panel while the person has a temporary password. */
export function ChangePasswordView() {
  const t = useTranslations('panel.password');
  const { signOut } = useSession();

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <PanelBrand className="justify-center" />
        <section className="flex flex-col gap-6 rounded-3xl border border-divider bg-surface p-6 sm:p-8">
          <header className="flex flex-col gap-1 text-center">
            <h1 className="text-2xl font-bold tracking-tight">{t('forcedTitle')}</h1>
            <p className="text-[15px] text-secondary">{t('forcedHint')}</p>
          </header>
          <ChangePasswordForm temporary submitLabel={t('forcedSubmit')} />
          <Button variant="ghost" onClick={() => signOut()}>
            {t('signOut')}
          </Button>
        </section>
      </div>
    </main>
  );
}

const FIELD_OF: Record<PasswordChangeProblem, 'current' | 'next' | 'confirmation'> = {
  currentPasswordRequired: 'current',
  passwordTooShort: 'next',
  weakPassword: 'next',
  samePassword: 'next',
  passwordsDoNotMatch: 'confirmation',
};

/** Current (or temporary) password, the new one twice. */
export function ChangePasswordForm({
  temporary = false,
  submitLabel,
  onDone,
  onCancel,
}: {
  temporary?: boolean;
  submitLabel: string;
  onDone?: () => void;
  onCancel?: () => void;
}) {
  const t = useTranslations('panel.password');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const { changePassword } = useSession();
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
  const [shown, setShown] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [currentInvalid, setCurrentInvalid] = useState(false);

  const problem = passwordChangeProblem(values);
  const visible = submitted ? problem : null;
  const errorOf = (field: 'current' | 'next' | 'confirmation') =>
    visible && FIELD_OF[visible] === field ? validationText(visible) : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFormError(null);
    if (problem) return;
    setBusy(true);
    try {
      await changePassword(values.currentPassword, values.newPassword);
      onDone?.();
    } catch (error) {
      setCurrentInvalid((error as { code?: string }).code === 'currentPasswordInvalid');
      setFormError(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  const set = (key: keyof typeof values) => (value: string) => {
    setValues((current) => ({ ...current, [key]: value }));
    if (key === 'currentPassword') setCurrentInvalid(false);
  };

  const field = (id: string, key: keyof typeof values, label: string, error: string | undefined, autoComplete: string, hint?: string) => (
    <Field htmlFor={id} label={label} hint={hint} error={error}>
      <Input
        id={id}
        type={shown ? 'text' : 'password'}
        autoComplete={autoComplete}
        value={values[key]}
        invalid={Boolean(error)}
        aria-describedby={fieldMessageId(id)}
        onChange={(event) => set(key)(event.target.value)}
      />
    </Field>
  );

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      {field(
        'password-current',
        'currentPassword',
        temporary ? t('temporary') : t('current'),
        errorOf('current') ?? (currentInvalid ? errorText('currentPasswordInvalid') : undefined),
        'current-password',
      )}
      {field('password-new', 'newPassword', t('new'), errorOf('next'), 'new-password', t('rules'))}
      {field('password-confirmation', 'confirmation', t('confirmation'), errorOf('confirmation'), 'new-password')}
      <button
        type="button"
        aria-pressed={shown}
        onClick={() => setShown((value) => !value)}
        className="flex items-center gap-2 self-start text-[14px] font-medium text-secondary transition hover:text-primary"
      >
        {shown ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
        {shown ? t('hide') : t('show')}
      </button>
      {formError && !currentInvalid && (
        <p role="alert" className="text-[14px] font-medium text-error-text">
          {formError}
        </p>
      )}
      <div className="flex flex-col-reverse gap-2 sm:flex-row sm:justify-end">
        {onCancel && (
          <Button variant="ghost" onClick={onCancel} disabled={busy}>
            {common('cancel')}
          </Button>
        )}
        <Button type="submit" size={temporary ? 'lg' : undefined} loading={busy} className={temporary ? 'w-full' : undefined}>
          {submitLabel}
        </Button>
      </div>
    </form>
  );
}
