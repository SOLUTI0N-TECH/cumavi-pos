'use client';

import { Button, Field, fieldMessageId, Input } from '@cumavi-pos/ui';
import { ChevronRight } from 'lucide-react';
import { useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type FormEvent, useEffect, useRef, useState } from 'react';

import {
  BOLIVIA_COUNTRY_CODE,
  formatPhone,
  isValidMobile,
  normalizePhone,
} from '@/features/ordering/domain/bolivian-phone';
import { panelConfig, usesMockData } from '@/panel/shared/config';
import { PanelBrand } from '@/panel/shared/shell/panel-brand';
import { safeNextPath } from '@/panel/shared/session-routes';
import { useErrorText } from '@/panel/shared/use-error-text';
import { DEMO_ACCOUNTS } from '../data/demo-accounts';
import { firebaseErrorCode, idTokenFromGoogle, sendSmsCode } from '../data/firebase-identity';
import { useSession } from './session-provider';

/** /panel/ingresar: Google or SMS (Firebase), a test phone, or a demo account. */
export function SignInView() {
  const t = useTranslations('panel.signIn');
  const router = useRouter();
  const searchParams = useSearchParams();
  const { state } = useSession();
  const next = safeNextPath(searchParams.get('next'));

  useEffect(() => {
    if (state.status === 'signedIn') router.replace(next);
  }, [state.status, next, router]);

  const mock = usesMockData('session');
  const firebase = mock ? null : panelConfig.firebase;
  const devPhone = mock || panelConfig.devAuth;

  return (
    <main className="flex min-h-dvh items-center justify-center px-4 py-10">
      <div className="flex w-full max-w-md flex-col gap-6">
        <PanelBrand className="justify-center" />
        <section className="flex flex-col gap-6 rounded-3xl border border-divider bg-surface p-6 sm:p-8">
          <header className="flex flex-col gap-1 text-center">
            <h1 className="text-2xl font-bold tracking-tight">{t('title')}</h1>
            <p className="text-[15px] text-secondary">{t('subtitle')}</p>
          </header>

          {firebase && <FirebaseSignIn />}
          {firebase && devPhone && <Divider label={t('or')} />}
          {devPhone && <DevPhoneSignIn />}
          {mock && <DemoAccounts />}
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

function Divider({ label }: { label: string }) {
  return (
    <div className="flex items-center gap-3 text-[13px] text-placeholder" aria-hidden>
      <span className="h-px flex-1 bg-divider" />
      {label}
      <span className="h-px flex-1 bg-divider" />
    </div>
  );
}

/** Google, or SMS code to a Bolivian phone. */
function FirebaseSignIn() {
  const t = useTranslations('panel.signIn');
  const errorText = useErrorText();
  const { signInWithIdToken } = useSession();
  const recaptchaRef = useRef<HTMLDivElement>(null);
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [confirm, setConfirm] = useState<((code: string) => Promise<string>) | null>(null);
  const [busy, setBusy] = useState<'google' | 'sms' | 'code' | null>(null);
  const [error, setError] = useState<string | null>(null);
  const config = panelConfig.firebase!;

  async function run(kind: 'google' | 'sms' | 'code', action: () => Promise<void>) {
    setBusy(kind);
    setError(null);
    try {
      await action();
    } catch (caught) {
      // Closing the Google popup is not an error worth showing.
      const firebaseCode = firebaseErrorCode(caught);
      setError(firebaseCode === 'cancelled' ? null : errorText(firebaseCode ?? caught));
    } finally {
      setBusy(null);
    }
  }

  function sendCode(event: FormEvent) {
    event.preventDefault();
    if (!isValidMobile(phone)) {
      setError(t('invalidPhone'));
      return;
    }
    void run('sms', async () => {
      const e164 = `+${BOLIVIA_COUNTRY_CODE}${normalizePhone(phone)}`;
      const check = await sendSmsCode(config, e164, recaptchaRef.current!);
      setConfirm(() => check);
    });
  }

  function verifyCode(event: FormEvent) {
    event.preventDefault();
    if (!/^\d{6}$/.test(code)) {
      setError(t('invalidCode'));
      return;
    }
    void run('code', async () => signInWithIdToken(await confirm!(code)));
  }

  return (
    <div className="flex flex-col gap-4">
      <Button
        variant="secondary"
        size="lg"
        loading={busy === 'google'}
        disabled={busy !== null}
        onClick={() => run('google', async () => signInWithIdToken(await idTokenFromGoogle(config)))}
      >
        {t('google')}
      </Button>

      <Divider label={t('or')} />

      {confirm ? (
        <form className="flex flex-col gap-4" onSubmit={verifyCode} noValidate>
          <Field
            htmlFor="sign-in-code"
            label={t('codeLabel')}
            hint={t('codeHint', { phone: formatPhone(phone) })}
            error={error ?? undefined}
          >
            <Input
              id="sign-in-code"
              inputMode="numeric"
              autoComplete="one-time-code"
              maxLength={6}
              value={code}
              invalid={Boolean(error)}
              aria-describedby={fieldMessageId('sign-in-code')}
              onChange={(event) => setCode(event.target.value.replace(/\D/g, ''))}
            />
          </Field>
          <Button type="submit" size="lg" loading={busy === 'code'} disabled={busy !== null}>
            {t('verify')}
          </Button>
          <Button variant="ghost" onClick={() => setConfirm(null)} disabled={busy !== null}>
            {t('changePhone')}
          </Button>
        </form>
      ) : (
        <form className="flex flex-col gap-4" onSubmit={sendCode} noValidate>
          <PhoneField id="sign-in-phone" value={phone} onChange={setPhone} error={error} />
          <Button type="submit" size="lg" loading={busy === 'sms'} disabled={busy !== null}>
            {t('sendCode')}
          </Button>
        </form>
      )}
      <div ref={recaptchaRef} />
    </div>
  );
}

/** `POST /v1/auth/dev` in development, or any phone with demo data. */
function DevPhoneSignIn() {
  const t = useTranslations('panel.signIn');
  const errorText = useErrorText();
  const { signInWithDevPhone } = useSession();
  const [phone, setPhone] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  async function submit(event: FormEvent) {
    event.preventDefault();
    if (!isValidMobile(phone)) {
      setError(t('invalidPhone'));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      await signInWithDevPhone(normalizePhone(phone));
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
        <p className="text-[13px] text-secondary">
          {usesMockData('session') ? t('mockHint') : t('devHint')}
        </p>
      </div>
      <PhoneField id="dev-phone" value={phone} onChange={setPhone} error={error} />
      <Button type="submit" size="lg" loading={busy}>
        {t('devSubmit')}
      </Button>
    </form>
  );
}

function PhoneField({
  id,
  value,
  onChange,
  error,
}: {
  id: string;
  value: string;
  onChange: (value: string) => void;
  error: string | null;
}) {
  const t = useTranslations('panel.signIn');
  return (
    <Field htmlFor={id} label={t('phoneLabel')} hint={t('phoneHint')} error={error ?? undefined}>
      <Input
        id={id}
        type="tel"
        inputMode="tel"
        autoComplete="tel-national"
        placeholder="7654 3210"
        value={value}
        invalid={Boolean(error)}
        aria-describedby={fieldMessageId(id)}
        onChange={(event) => onChange(event.target.value)}
      />
    </Field>
  );
}

/** One button per role template, to see the panel as each person (mock data). */
function DemoAccounts() {
  const t = useTranslations('panel.signIn');
  const { signInWithDevPhone } = useSession();
  const [busyPhone, setBusyPhone] = useState<string | null>(null);

  return (
    <div className="flex flex-col gap-3 border-t border-divider pt-5">
      <div className="flex flex-col gap-1">
        <h2 className="text-base font-bold">{t('demoTitle')}</h2>
        <p className="text-[13px] text-secondary">{t('demoHint')}</p>
      </div>
      <ul className="flex flex-col gap-2">
        {DEMO_ACCOUNTS.map((account) => (
          <li key={account.phone}>
            <button
              type="button"
              disabled={busyPhone !== null}
              onClick={async () => {
                setBusyPhone(account.phone);
                try {
                  await signInWithDevPhone(account.phone);
                } finally {
                  setBusyPhone(null);
                }
              }}
              className="flex w-full items-center gap-3 rounded-xl border border-divider px-4 py-3 text-left transition hover:border-ink disabled:opacity-60"
            >
              <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-semibold">{account.memberships[0]?.role.name}</span>
                <span className="truncate text-[13px] text-secondary">
                  {account.user.displayName} · {formatPhone(account.phone)}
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
