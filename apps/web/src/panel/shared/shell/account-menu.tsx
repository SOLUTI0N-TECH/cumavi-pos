'use client';

import {
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from '@cumavi-pos/ui';
import { Building2, LogOut, UserRound } from 'lucide-react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

import { formatPhone } from '@/features/ordering/domain/bolivian-phone';
import { useSession, useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { PANEL_HOME_PATH, PANEL_SIGN_IN_PATH } from '../session-routes';

/** Avatar menu: my account, switch business, sign out. */
export function AccountMenu() {
  const t = useTranslations('panel.shell');
  const router = useRouter();
  const { user, memberships } = useSignedInSession();
  const { signOut } = useSession();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger
        aria-label={t('account')}
        className="rounded-full transition hover:opacity-85 focus-visible:outline-2"
      >
        <Avatar name={user.displayName} />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel className="flex flex-col gap-0.5 normal-case">
          <span className="text-[15px] font-bold text-primary">{user.displayName}</span>
          <span className="font-normal">{user.phone ? formatPhone(user.phone) : user.email}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem onSelect={() => router.push('/panel/cuenta/')}>
          <UserRound className="size-4" />
          {t('myAccount')}
        </DropdownMenuItem>
        {memberships.length > 1 && (
          <DropdownMenuItem onSelect={() => router.push(PANEL_HOME_PATH)}>
            <Building2 className="size-4" />
            {t('switchBusiness')}
          </DropdownMenuItem>
        )}
        <DropdownMenuSeparator />
        <DropdownMenuItem
          destructive
          onSelect={async () => {
            await signOut();
            router.replace(PANEL_SIGN_IN_PATH);
          }}
        >
          <LogOut className="size-4" />
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
