import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { RolesView } from '@/panel/features/roles/presentation/roles-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('roles') };
}

export default function RolesPage() {
  return <RolesView />;
}
