'use client';

import {
  AppShell,
  Avatar,
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
  navItemClasses,
  SidebarSection,
  useAppShell,
} from '@cumavi-pos/ui';
import { LogOut } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useSession, useSignedInSession } from '@/features/session/presentation/session-provider';
import { SIGN_IN_PATH } from '../session-routes';
import { AdminBrand } from './admin-brand';
import { NAV_GROUPS, type NavSection, sectionsFor } from './navigation';

/** Layout of the signed-in superadmin: sidebar by platform permissions, top bar. */
export function AdminShell({ children }: { children: ReactNode }) {
  const t = useTranslations();
  const { user, admin } = useSignedInSession();
  const sections = sectionsFor(admin);

  const sidebar = (
    <>
      <div className="flex h-16 shrink-0 items-center border-b border-divider px-5">
        <AdminBrand />
      </div>
      <nav aria-label={t('shell.menu')} className="flex flex-col py-2">
        {NAV_GROUPS.map((group) => {
          const items = sections.filter((section) => section.group === group);
          if (items.length === 0) return null;
          return (
            <SidebarSection key={group} title={t(`nav.groups.${group}`)}>
              {items.map((section) => (
                <NavLink key={section.key} section={section} />
              ))}
            </SidebarSection>
          );
        })}
      </nav>
    </>
  );

  const topbar = (
    <>
      <span className="truncate text-[15px] font-semibold text-secondary">{admin.role.name}</span>
      <div className="flex-1" />
      <AccountMenu name={user.displayName} detail={user.email ?? user.phone ?? ''} />
    </>
  );

  return (
    <AppShell sidebar={sidebar} topbar={topbar} menuLabel={t('shell.menu')} closeMenuLabel={t('shell.closeMenu')}>
      {children}
    </AppShell>
  );
}

function NavLink({ section }: { section: NavSection }) {
  const t = useTranslations('nav.items');
  const pathname = usePathname();
  const { closeNavigation } = useAppShell();
  const active = section.href === '/' ? pathname === '/' : pathname.startsWith(section.href);
  const Icon = section.icon;

  return (
    <Link
      href={section.href}
      onClick={closeNavigation}
      aria-current={active ? 'page' : undefined}
      className={navItemClasses(active)}
    >
      <Icon className="size-5 shrink-0" />
      {t(section.key)}
    </Link>
  );
}

function AccountMenu({ name, detail }: { name: string; detail: string }) {
  const t = useTranslations('shell');
  const router = useRouter();
  const { signOut } = useSession();

  return (
    <DropdownMenu>
      <DropdownMenuTrigger aria-label={t('account')} className="rounded-full transition hover:opacity-85">
        <Avatar name={name} />
      </DropdownMenuTrigger>
      <DropdownMenuContent>
        <DropdownMenuLabel className="flex flex-col gap-0.5 normal-case">
          <span className="text-[15px] font-bold text-primary">{name}</span>
          <span className="font-normal">{detail}</span>
        </DropdownMenuLabel>
        <DropdownMenuSeparator />
        <DropdownMenuItem
          destructive
          onSelect={async () => {
            await signOut();
            router.replace(SIGN_IN_PATH);
          }}
        >
          <LogOut className="size-4" />
          {t('signOut')}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  );
}
