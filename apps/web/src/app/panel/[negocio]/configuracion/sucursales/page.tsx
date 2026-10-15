import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BranchesView } from '@/panel/features/branches/presentation/branches-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('branches') };
}

export default function BranchesPage() {
  return <BranchesView />;
}
