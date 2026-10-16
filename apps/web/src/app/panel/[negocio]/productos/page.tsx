import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { ProductsView } from '@/panel/features/catalog/presentation/products-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.catalog.products');
  return { title: t('title') };
}

export default function ProductsPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <ProductsView />
    </Suspense>
  );
}
