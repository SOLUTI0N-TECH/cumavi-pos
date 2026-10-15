import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BusinessProfileView } from '@/panel/features/settings/presentation/business-profile-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('business') };
}

export default function BusinessSettingsPage() {
  return <BusinessProfileView />;
}
