'use client';

import { isApiError } from '@cumavi-pos/api-client';
import { Button, Field, fieldMessageId, Input } from '@cumavi-pos/ui';
import { ChevronRight } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useState } from 'react';

import { adminConfig, usesMockData } from '@/shared/config';
import { AdminBrand } from '@/shared/shell/admin-brand';
import { safeNextPath } from '@/shared/session-routes';
import { idTokenFromGoogle, isCancelledPopup } from '../data/google-identity';
import { DEMO_ADMINS } from '../data/mock-auth-repository';
import { useSession } from './session-provider';

/** Bolivian mobile: 8 digits starting with 6 or 7 (same rule as the POS app). */
function normalizePhone(input: string): string {
  const digits = input.replace(/\D/g, '');
  return digits.length === 11 && digits.startsWith('591') ? digits.slice(3) : digits;
}

/** /ingresar: Google for the team, a test phone in development, demo accounts with mock data. */
export function SignInView() {
  const t = useTranslations('signIn');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state } = useSession();
  const next = safeNextPath(searchParams.get('next'));

  useEffect(() => {
    if (state.status === 'signedIn') router.replace(next);
  }, [state.status, next, router]);

  const firebase = usesMockData ? null : adminConfig.firebase;
  const devPhone = usesMockData || adminConfig.devAuth;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <AdminBrand className="justify-center" />
        <section className="flex flex-col gap-6 rounded-3xl border border-divider bg-surface p-6 sm:p-8">
          <header className="flex flex-col gap-1 text-center">
            <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
            <p className="text-[15px] text-secondary">{t('subtitle')}</p>
          </header>
          {firebase && <GoogleSignIn />}
          {devPhone && <DevPhoneSignIn />}
          {usesMockData && <DemoAdmins />}
          {!firebase && !devPhone && (
            <p role="alert" className="text-center text-[15px] text-secondary">
              {t('unavailable')}
            </p>
          )}
        </section>
      </div>
    </main>
  );
}

function useErrorText(): (error: unknown) => string {
  const t = useTranslations('errors');
  return (error) => {
    const code = isApiError(error) ? error.code : 'unknown';
    type ErrorKey = Parameters<typeof t>[0];
    return t.has(code as ErrorKey) ? t(code as ErrorKey) : t('unknown');
  };
}

function GoogleSignIn() {
  const t = useTranslations('signIn');
  const errorText = useErrorText();
  const { signInWithIdToken } = useSession();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-2">
      <Button
        variant="secondary"
        size="lg"
        loading={busy}
        onClick={async () => {
          setBusy(true);
          setError(null);
          try {
            await signInWithIdToken(await idTokenFromGoogle(adminConfig.firebase!));
          } catch (caught) {
            if (!isCancelledPopup(caught)) setError(errorText(caught));
          } finally {
            setBusy(false);
          }
        }}
      >
        {t('google')}
      </Button>
      {error && (
        <p role="alert" className="text-center text-[13px] text-error-text">
          {error}
        </p>
      )}
    </div>
  );
}

function DevPhoneSignIn() {
  const t = useTranslations('signIn');
  const errorText = useErrorText();
  const { signInWithDevPhone } = useSession();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    const digits = normalizePhone(phone);
    if (!/^[67]\d{7}$/.test(digits)) {
      setError(t('invalidPhone'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithDevPhone(digits);
    } catch (caught) {
      setError(errorText(caught));
    } finally {
      setBusy(false);
    }
  }

  return (
    <form className="flex flex-col gap-4" onSubmit={submit} noValidate>
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-bold">{t('devTitle')}</h2>
        <p className="text-[13px] text-secondary">{usesMockData ? t('mockHint') : t('devHint')}</p>
      </div>
      <Field htmlFor="dev-phone" label={t('phoneLabel')} hint={t('phoneHint')} error={error ?? undefined}>
        <Input
          id="dev-phone"
          type="tel"
          inputMode="tel"
          autoComplete="tel-national"
          placeholder="7000 0001"
          value={phone}
          invalid={Boolean(error)}
          aria-describedby={fieldMessageId('dev-phone')}
          onChange={(event) => setPhone(event.target.value)}
        />
      </Field>
      <Button type="submit" size="lg" loading={busy}>
        {t('devSubmit')}
      </Button>
    </form>
  );
}

function DemoAdmins() {
  const t = useTranslations('signIn');
  const { signInWithDevPhone } = useSession();
  const [busyPhone, setBusyPhone] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3 border-t border-divider pt-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-bold">{t('demoTitle')}</h2>
        <p className="text-[13px] text-secondary">{t('demoHint')}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {DEMO_ADMINS.map((demo) => (
          <li key={demo.phone}>
            <button
              type="button"
              disabled={busyPhone !== null}
              onClick={async () => {
                setBusyPhone(demo.phone);
                try {
                  await signInWithDevPhone(demo.phone);
                } finally {
                  setBusyPhone(null);
                }
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-divider px-4 py-3 text-left transition hover:border-ink disabled:opacity-60"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{demo.admin.role.name}</span>
                <span className="truncate text-[13px] text-secondary">{demo.user.displayName}</span>
              </span>
              <ChevronRight className="size-5 text-secondary" />
            </button>
          </li>
        ))}
      </ul>
    </div>
  );
}
