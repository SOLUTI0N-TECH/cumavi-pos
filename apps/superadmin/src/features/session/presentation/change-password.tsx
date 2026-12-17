'use client';

import { Button, Field, fieldMessageId, Input } from '@cumavi-pos/ui';
import { Eye, EyeOff } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type FormEvent, useState } from 'react';

import { AdminBrand } from '@/shared/shell/admin-brand';
import { useErrorText } from '@/shared/use-error-text';
import { type PasswordChangeProblem, passwordChangeProblem } from '../domain/password';
import { useSession } from './session-provider';

const FIELD_OF: Record<PasswordChangeProblem, 'current' | 'next' | 'confirmation'> = {
  currentPasswordRequired: 'current',
  passwordTooShort: 'next',
  weakPassword: 'next',
  samePassword: 'next',
  passwordsDoNotMatch: 'confirmation',
};

/** Shown instead of the app while the account has a temporary password (the seeded superadmin starts with one). */
export function ChangePasswordView() {
  const t = useTranslations('password');
  const errorText = useErrorText();
  const { changePassword, signOut } = useSession();
  const [values, setValues] = useState({ currentPassword: '', newPassword: '', confirmation: '' });
  const [shown, setShown] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [busy, setBusy] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [currentInvalid, setCurrentInvalid] = useState(false);

  const problem = passwordChangeProblem(values);
  const visible = submitted ? problem : null;
  const errorOf = (field: 'current' | 'next' | 'confirmation') =>
    visible && FIELD_OF[visible] === field ? t(`problems.${visible}`) : undefined;

  async function submit(event: FormEvent) {
    event.preventDefault();
    setSubmitted(true);
    setFormError(null);
    if (problem) return;
    setBusy(true);
    try {
      await changePassword(values.currentPassword, values.newPassword);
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
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <AdminBrand className="justify-center" />
        <section className="flex flex-col gap-6 rounded-3xl border border-divider bg-surface p-6 sm:p-8">
          <header className="flex flex-col gap-1 text-center">
            <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
            <p className="text-[15px] text-secondary">{t('hint')}</p>
          </header>
          <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
            {field(
              'password-current',
              'currentPassword',
              t('temporary'),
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
            <Button type="submit" size="lg" loading={busy}>
              {t('submit')}
            </Button>
          </form>
          <Button variant="ghost" onClick={() => signOut()}>
            {t('signOut')}
          </Button>
        </section>
      </div>
    </main>
  );
}
