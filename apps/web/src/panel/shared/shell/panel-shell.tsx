'use client';

import { AppShell, Avatar, buttonClasses, navItemClasses, SidebarSection, useAppShell } from '@cumavi-pos/ui';
import { ExternalLink } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { SubscriptionBanner } from '@/panel/features/subscription/presentation/subscription-banner';
import { awaitsBackend } from '../config';
import { AccountMenu } from './account-menu';
import { BranchSwitcher } from './branch-switcher';
import { NAV_GROUPS, type NavSection, sectionHref, sectionsFor } from './navigation';
import { PanelBrand } from './panel-brand';

/** Layout of `/panel/<slug>`: sidebar with the sections the role allows, top bar. */
export function PanelShell({ children }: { children: ReactNode }) {
  const t = useTranslations('panel');
  const { membership, business, branch } = useActiveBusiness();
  const sections = sectionsFor(membership, branch?.id);

  const sidebar = (
    <>
      <div className="flex h-16 shrink-0 items-center border-b border-divider px-5">
        <PanelBrand />
      </div>
      <div className="flex items-center gap-3 px-5 py-4">
        <Avatar name={business.name} />
        <div className="flex min-w-0 flex-col">
          <span className="truncate font-bold">{business.name}</span>
          <span className="truncate text-[13px] text-secondary">{membership.role.name}</span>
        </div>
      </div>
      <nav aria-label={t('shell.menu')} className="flex flex-col pb-6">
        {NAV_GROUPS.map((group) => {
          const items = sections.filter((section) => section.group === group);
          if (items.length === 0) return null;
          return (
            <SidebarSection key={group} title={t(`nav.groups.${group}`)}>
              {items.map((section) => (
                <NavLink key={section.key} slug={business.slug} section={section} />
              ))}
            </SidebarSection>
          );
        })}
      </nav>
    </>
  );

  const topbar = (
    <>
      <BranchSwitcher />
      <div className="flex-1" />
      <a
        href={`/${business.slug}/`}
        target="_blank"
        rel="noopener"
        className={buttonClasses('secondary', 'sm')}
        aria-label={t('shell.viewStore')}
      >
        <ExternalLink className="size-4" />
        <span className="hidden sm:inline">{t('shell.viewStore')}</span>
      </a>
      <AccountMenu />
    </>
  );

  return (
    <AppShell sidebar={sidebar} topbar={topbar} menuLabel={t('shell.menu')} closeMenuLabel={t('shell.closeMenu')}>
      {/* No plans or billing in the backend yet: no made-up trial notice for real businesses. */}
      {!awaitsBackend('subscription') && <SubscriptionBanner />}
      {children}
    </AppShell>
  );
}

function NavLink({ slug, section }: { slug: string; section: NavSection }) {
  const t = useTranslations('panel.nav.items');
  const pathname = usePathname();
  const { closeNavigation } = useAppShell();
  const href = sectionHref(slug, section);
  const active = section.path ? pathname.startsWith(href.replace(/\/$/, '')) : pathname === href || `${pathname}/` === href;
  const Icon = section.icon;

  return (
    <Link
      href={href}
      onClick={closeNavigation}
      aria-current={active ? 'page' : undefined}
      className={navItemClasses(active)}
    >
      <Icon className="size-5 shrink-0" />
      {t(section.key)}
    </Link>
  );
}
