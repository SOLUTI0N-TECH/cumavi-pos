'use client';

import { Avatar, EmptyState, PageHeader, StatusPill } from '@cumavi-pos/ui';
import { ChevronRight, Store } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect } from 'react';

import { useSignedInSession } from '@/panel/features/session/presentation/session-provider';
import { PanelTopBar } from '@/panel/shared/shell/panel-top-bar';

/** /panel: pick a business; with only one, go straight into it. */
export function BusinessPicker() {
  const t = useTranslations('panel.businesses');
  const router = useRouter();
  const { memberships } = useSignedInSession();
  const only = memberships.length === 1 ? memberships[0] : null;

  useEffect(() => {
    if (only) router.replace(`/panel/${only.business.slug}/`);
  }, [only, router]);

  return (
    <div className="flex min-h-dvh flex-col">
      <PanelTopBar />
      <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-8 sm:px-6">
        {memberships.length === 0 ? (
          <EmptyState
            className="mt-6"
            icon={<Store className="size-7" />}
            title={t('emptyTitle')}
            message={t('emptyMessage')}
          />
        ) : (
          <>
            <PageHeader title={t('title')} description={t('subtitle')} />
            <ul className="grid gap-3 sm:grid-cols-2">
              {memberships.map((membership) => (
                <li key={membership.id}>
                  <Link
                    href={`/panel/${membership.business.slug}/`}
                    className="flex items-center gap-4 rounded-2xl border border-divider bg-surface p-4 transition hover:border-ink"
                  >
                    <Avatar name={membership.business.name} />
                    <span className="flex min-w-0 flex-1 flex-col gap-1">
                      <span className="truncate font-bold">{membership.business.name}</span>
                      <span className="flex flex-wrap items-center gap-2 text-[13px] text-secondary">
                        {membership.isOwner ? t('owner') : membership.role.name}
                        {membership.business.status !== 'active' && (
                          <StatusPill tone="error" className="py-0.5">
                            {t('suspended')}
                          </StatusPill>
                        )}
                      </span>
                    </span>
                    <ChevronRight className="size-5 text-secondary" />
                  </Link>
                </li>
              ))}
            </ul>
          </>
        )}
      </main>
    </div>
  );
}
