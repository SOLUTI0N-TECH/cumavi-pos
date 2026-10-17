import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PurchasesView } from '@/panel/features/purchases/presentation/purchases-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.purchases');
  return { title: t('title') };
}

export default function PurchasesPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <PurchasesView />
    </Suspense>
  );
}
