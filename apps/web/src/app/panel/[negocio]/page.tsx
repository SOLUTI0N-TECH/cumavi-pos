import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { HomeView } from '@/panel/features/home/presentation/home-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.nav.items');
  return { title: t('home') };
}

export default function HomePage() {
  return <HomeView />;
}
