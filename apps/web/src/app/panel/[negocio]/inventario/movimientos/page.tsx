import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { MovementsView } from '@/panel/features/inventory/presentation/movements-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.tabs');
  return { title: t('movements') };
}

export default function MovementsPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <MovementsView />
    </Suspense>
  );
}
