import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BusinessPicker } from '@/panel/features/business/presentation/business-picker';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.businesses');
  return { title: t('title') };
}

export default function BusinessesPage() {
  return <BusinessPicker />;
}
