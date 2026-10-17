import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { OnlineStoreView } from '@/panel/features/online-store/presentation/online-store-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.onlineStore');
  return { title: t('title') };
}

export default function OnlineStorePage() {
  return <OnlineStoreView />;
}
