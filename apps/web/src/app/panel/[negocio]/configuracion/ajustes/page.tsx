import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PreferencesView } from '@/panel/features/settings/presentation/preferences-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('preferences') };
}

export default function PreferencesPage() {
  return <PreferencesView />;
}
