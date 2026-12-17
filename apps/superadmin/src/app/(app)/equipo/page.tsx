import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { TeamView } from '@/features/team/presentation/team-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('team');
  return { title: t('title') };
}

export default function TeamPage() {
  return (
    <RequirePermission anyOf={['platform.superadmins.manage']} module="team">
      <TeamView />
    </RequirePermission>
  );
}
