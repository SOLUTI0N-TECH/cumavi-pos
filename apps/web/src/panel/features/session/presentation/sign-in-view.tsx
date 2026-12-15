'use client';

import { Button, Field, fieldMessageId, Input } from '@cumavi-pos/ui';
import { ChevronRight, Eye, EyeOff } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useState } from 'react';

import { usesMockData } from '@/panel/shared/config';
import { PanelBrand } from '@/panel/shared/shell/panel-brand';
import { safeNextPath } from '@/panel/shared/session-routes';
import { useErrorText } from '@/panel/shared/use-error-text';
import { DEMO_ACCOUNTS, DEMO_PASSWORD } from '../data/demo-accounts';
import { useSession } from './session-provider';

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

/** /panel/ingresar: email and password, the same account as in the POS app. */
export function SignInView() {
  const t = useTranslations('panel.signIn');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state } = useSession();
  const next = safeNextPath(searchParams.get('next'));
  const mock = usesMockData('session');

  useEffect(() => {
    if (state.status === 'signedIn') router.replace(next);
  }, [state.status, next, router]);

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <PanelBrand className="justify-center" />
        <section className="flex flex-col gap-6 rounded-3xl border border-divider bg-surface p-6 sm:p-8">
          <header className="flex flex-col gap-1 text-center">
            <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
            <p className="text-[15px] text-secondary">{t('subtitle')}</p>
          </header>

          <PasswordSignIn />
          {mock && <DemoAccounts />}
        </section>
      </div>
    </main>
  );
}

function PasswordSignIn() {
  const t = useTranslations('panel.signIn');
  const errorText = useErrorText();
  const { signInWithPassword } = useSession();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [busy, setBusy] = useState(false);
  const [errors, setErrors] = useState<{ email?: string; password?: string; form?: string }>({});

  async function submit(event: FormEvent) {
    event.preventDefault();
    const found = {
      email: EMAIL.test(email.trim()) ? undefined : t('invalidEmail'),
      password: password ? undefined : t('passwordRequired'),
    };
    setErrors(found);
    if (found.email || found.password) return;

    setBusy(true);
    try {
      await signInWithPassword(email.trim(), password);
    } catch (caught) {
      setErrors({ form: errorText(caught) });
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <Field htmlFor="sign-in-email" label={t('emailLabel')} error={errors.email}>
        <Input
          id="sign-in-email"
          type="email"
          inputMode="email"
          autoComplete="username"
          placeholder={t('emailPlaceholder')}
          value={email}
          invalid={Boolean(errors.email)}
          aria-describedby={fieldMessageId('sign-in-email')}
          onChange={(event) => setEmail(event.target.value)}
        />
      </Field>

      <Field htmlFor="sign-in-password" label={t('passwordLabel')} error={errors.password}>
        <div className="relative">
          <Input
            id="sign-in-password"
            type={showPassword ? 'text' : 'password'}
            autoComplete="current-password"
            value={password}
            invalid={Boolean(errors.password)}
            aria-describedby={fieldMessageId('sign-in-password')}
            className="pr-12"
            onChange={(event) => setPassword(event.target.value)}
          />
          <button
            type="button"
            aria-label={showPassword ? t('hidePassword') : t('showPassword')}
            aria-pressed={showPassword}
            onClick={() => setShowPassword((shown) => !shown)}
            className="absolute inset-y-0 right-0 flex w-12 items-center justify-center rounded-r-lg text-secondary transition hover:text-primary"
          >
            {showPassword ? <EyeOff className="size-5" /> : <Eye className="size-5" />}
          </button>
        </div>
      </Field>

      {errors.form && (
        <p role="alert" className="text-[14px] font-medium text-error-text">
          {errors.form}
        </p>
      )}

      <Button type="submit" size="lg" loading={busy}>
        {t('submit')}
      </Button>
      <p className="text-center text-[13px] text-secondary">{t('forgotHint')}</p>
    </form>
  );
}

/** One button per role template, to see the panel as each person (mock data). */
function DemoAccounts() {
  const t = useTranslations('panel.signIn');
  const { signInWithPassword } = useSession();
  const [busyEmail, setBusyEmail] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3 border-t border-divider pt-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-bold">{t('demoTitle')}</h2>
        <p className="text-[13px] text-secondary">{t('demoHint', { password: DEMO_PASSWORD })}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {DEMO_ACCOUNTS.map(({ user, memberships }) => (
          <li key={user.id}>
            <button
              type="button"
              disabled={busyEmail !== null}
              onClick={async () => {
                setBusyEmail(user.email);
                try {
                  await signInWithPassword(user.email ?? '', DEMO_PASSWORD);
                } finally {
                  setBusyEmail(null);
                }
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-divider px-4 py-3 text-left transition hover:border-ink disabled:opacity-60"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{memberships[0]?.role.name}</span>
                <span className="truncate text-[13px] text-secondary">
                  {user.displayName} · {user.email}
                </span>
              </span>
              <ChevronRight className="size-5 text-secondary" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
