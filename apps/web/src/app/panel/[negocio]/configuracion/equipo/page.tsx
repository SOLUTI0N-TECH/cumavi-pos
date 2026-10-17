import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { TeamView } from '@/panel/features/team/presentation/team-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('team') };
}

export default function TeamPage() {
  return <TeamView />;
}
