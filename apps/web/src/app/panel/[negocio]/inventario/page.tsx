import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { StockView } from '@/panel/features/inventory/presentation/stock-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory');
  return { title: t('title') };
}

export default function StockPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <StockView />
    </Suspense>
  );
}
