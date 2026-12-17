'use client';

import { Button, EmptyState, Spinner } from '@cumavi-pos/ui';
import { Lock, WifiOff } from 'lucide-react';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { type ReactNode, useEffect } from 'react';
import { toast } from 'sonner';

import { SIGN_IN_PATH } from '@/shared/session-routes';
import { ChangePasswordView } from './change-password';
import { useSession } from './session-provider';

/** Shows the app only to a signed-in superadmin; the sign-in page is always shown. */
export function SessionGate({ children }: { children: ReactNode }) {
  const { state, signOut } = useSession();
  const pathname = usePathname();
  const router = useRouter();
  const t = useTranslations();
  const onSignInPage = pathname.startsWith(SIGN_IN_PATH);

  useEffect(() => {
    if (state.status !== 'signedOut' || onSignInPage) return;
    if (state.expired) toast.error(t('errors.unauthenticated'));
    router.replace(`${SIGN_IN_PATH}?next=${encodeURIComponent(pathname)}`);
  }, [state, onSignInPage, pathname, router, t]);

  if (state.status === 'signedIn') return state.user.mustChangePassword && !onSignInPage ? <ChangePasswordView /> : children;
  if (onSignInPage) return children;

  if (state.status === 'denied' || state.status === 'unavailable') {
    const denied = state.status === 'denied';
    return (
      <main className="mx-auto flex min-h-dvh max-w-md items-center px-4">
        <EmptyState
          className="w-full"
          icon={denied ? <Lock className="size-7" /> : <WifiOff className="size-7" />}
          title={denied ? t('access.deniedTitle') : t('unavailable.title')}
          message={denied ? t('access.deniedMessage') : t('unavailable.message')}
          action={
            denied ? (
              <Button onClick={signOut}>{t('access.useAnotherAccount')}</Button>
            ) : (
              <Button onClick={() => window.location.reload()}>{t('unavailable.retry')}</Button>
            )
          }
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
