import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SettingsIndex } from '@/panel/features/settings/presentation/settings-index';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings');
  return { title: t('title') };
}

export default function SettingsPage() {
  return <SettingsIndex />;
}
