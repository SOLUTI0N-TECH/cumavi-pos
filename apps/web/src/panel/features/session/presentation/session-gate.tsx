'use client';

import { Button, EmptyState, Spinner } from '@cumavi-pos/ui';
import { WifiOff } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect } from 'react';
import { toast } from 'sonner';

import { PANEL_SIGN_IN_PATH } from '@/panel/shared/session-routes';
import { ChangePasswordView } from './change-password';
import { useSession } from './session-provider';

/**
 * Shows the panel only with a session; otherwise sends the person to sign in
 * and comes back to the same page afterwards. The sign-in page is always shown;
 * with a temporary password, the panel waits until it is changed.
 */
export function SessionGate({ children }: { children: ReactNode }) {
  const { state } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations('panel');
  const errors = useTranslations('errors');
  const onSignInPage = pathname.startsWith(PANEL_SIGN_IN_PATH.replace(/\/$/, ''));

  useEffect(() => {
    if (state.status !== 'signedOut' || onSignInPage) return;
    if (state.expired) toast.error(errors('unauthenticated'));
    router.replace(`${PANEL_SIGN_IN_PATH}?next=${encodeURIComponent(pathname)}`);
  }, [state, onSignInPage, pathname, router, errors]);

  if (onSignInPage) return children;
  // A temporary password (set by the owner or the superadmin) is changed before anything else.
  if (state.status === 'signedIn') return state.user.mustChangePassword ? <ChangePasswordView /> : children;

  if (state.status === 'unavailable') {
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center px-4">
        <EmptyState
          className="w-full"
          icon={<WifiOff className="size-7" />}
          title={t('unavailable.title')}
          message={t('unavailable.message')}
          action={<Button onClick={() => window.location.reload()}>{t('unavailable.retry')}</Button>}
        />
      </main>
    );
  }

  return (
    <main className="flex min-h-dvh flex-col items-center justify-center gap-3 text-secondary">
      <Spinner className="size-7" />
      <p className="text-[15px]">{t('loading')}</p>
    </main>
  );
}
