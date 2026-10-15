'use client';

import { buttonClasses, EmptyState } from '@cumavi-pos/ui';
import { Ban, Lock } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { PANEL_HOME_PATH } from '@/panel/shared/session-routes';
import { PanelTopBar } from '@/panel/shared/shell/panel-top-bar';

/** Full page shown instead of a business the person cannot open. */
export function AccessScreen({ kind }: { kind: 'notMember' | 'suspended' }) {
  const t = useTranslations('panel.access');
  const notMember = kind === 'notMember';

  return (
    <div className="flex min-h-dvh flex-col">
      <PanelTopBar />
      <main className="mx-auto flex w-full max-w-md flex-1 items-center px-4 py-10">
        <EmptyState
          className="w-full"
          icon={notMember ? <Lock className="size-7" /> : <Ban className="size-7" />}
          title={notMember ? t('notMemberTitle') : t('suspendedTitle')}
          message={notMember ? t('notMemberMessage') : t('suspendedMessage')}
          action={
            <Link href={PANEL_HOME_PATH} className={buttonClasses('primary')}>
              {t('backToBusinesses')}
            </Link>
          }
        />
      </main>
    </div>
  );
}
