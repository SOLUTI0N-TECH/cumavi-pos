import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { StorePosterView } from '@/panel/features/online-store/presentation/store-poster-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.onlineStore.posterPage');
  return { title: t('title') };
}

export default function StorePosterPage() {
  return <StorePosterView />;
}
