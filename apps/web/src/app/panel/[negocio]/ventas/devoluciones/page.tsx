import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ReturnsView } from '@/panel/features/sales/presentation/returns-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.sales.tabs');
  return { title: t('returns') };
}

export default function ReturnsPage() {
  return <ReturnsView />;
}
