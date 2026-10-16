import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { CategoriesView } from '@/panel/features/catalog/presentation/categories-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.catalog.categories');
  return { title: t('title') };
}

export default function CategoriesPage() {
  return <CategoriesView />;
}
