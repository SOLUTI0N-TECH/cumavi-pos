'use client';

import { Avatar, Button, Card, CardHeader, Dialog, PageHeader, StatusPill } from '@cumavi-pos/ui';
import { KeyRound, LogOut } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { ChangePasswordForm } from '@/panel/features/session/presentation/change-password';
import { useSession, useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { PANEL_SIGN_IN_PATH } from '@/panel/shared/session-routes';
import { PanelTopBar } from '@/panel/shared/shell/panel-top-bar';

/** /panel/cuenta: who I am, my password, my businesses and roles, sign out. */
export function AccountView() {
  const t = useTranslations('panel.account');
  const shell = useTranslations('panel.shell');
  const businesses = useTranslations('panel.businesses');
  const router = useRouter();
  const { user, memberships } = useSignedInSession();
  const { signOut } = useSession();
  const [signingOut, setSigningOut] = useState(false);
  const [changingPassword, setChangingPassword] = useState(false);
  const password = useTranslations('panel.password');
  const common = useTranslations('panel.common');

  const rows: [string, string][] = [
    [t('name'), user.displayName],
    [t('phone'), user.phone ? formatPhone(user.phone) : t('empty')],
    [t('email'), user.email ?? t('empty')],
  ];

  return (
    <div className="flex min-h-dvh flex-col">
      <PanelTopBar />
      <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col gap-4 px-4 py-8 sm:px-6">
        <PageHeader
          title={t('title')}
          actions={
            <Button
              variant="secondary"
              size="sm"
              loading={signingOut}
              onClick={async () => {
                setSigningOut(true);
                await signOut();
                router.replace(PANEL_SIGN_IN_PATH);
              }}
            >
              <LogOut className="size-4" />
              {shell('signOut')}
            </Button>
          }
        />
        <Card>
          <CardHeader title={t('profile')} />
          <div className="flex items-center gap-4">
            <Avatar name={user.displayName} />
            <dl className="grid flex-1 gap-x-6 gap-y-2 sm:grid-cols-[auto_1fr]">
              {rows.map(([label, value]) => (
                <div key={label} className="contents">
                  <dt className="text-sm font-semibold text-secondary">{label}</dt>
                  <dd className="text-[15px]">{value}</dd>
                </div>
              ))}
            </dl>
          </div>
        </Card>
        <Card>
          <CardHeader
            title={password('title')}
            description={password('hint')}
            action={
              <Button variant="secondary" size="sm" onClick={() => setChangingPassword(true)}>
                <KeyRound className="size-4" />
                {password('change')}
              </Button>
            }
          />
        </Card>
        <Card>
          <CardHeader title={t('businesses')} />
          <ul className="flex flex-col divide-y divide-divider">
            {memberships.map((membership) => (
              <li key={membership.id} className="flex flex-wrap items-center gap-3 py-3">
                <Link href={`/panel/${membership.business.slug}/`} className="font-semibold hover:underline">
                  {membership.business.name}
                </Link>
                <span className="text-[13px] text-secondary">
                  {membership.isOwner ? businesses('owner') : membership.role.name}
                </span>
                {membership.business.status !== 'active' && (
                  <StatusPill tone="error" className="py-0.5">
                    {businesses('suspended')}
                  </StatusPill>
                )}
              </li>
            ))}
          </ul>
        </Card>
      </main>
      {changingPassword && (
        <Dialog
          open
          onOpenChange={(open) => !open && setChangingPassword(false)}
          title={password('change')}
          closeLabel={common('close')}
        >
          <ChangePasswordForm
            submitLabel={password('submit')}
            onCancel={() => setChangingPassword(false)}
            onDone={() => {
              setChangingPassword(false);
              toast.success(password('changed'));
            }}
          />
        </Dialog>
      )}
    </div>
  );
}
