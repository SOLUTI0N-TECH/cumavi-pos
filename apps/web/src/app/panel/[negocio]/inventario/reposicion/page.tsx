import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { RestockView } from '@/panel/features/inventory/presentation/restock-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.tabs');
  return { title: t('restock') };
}

export default function RestockPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <RestockView />
    </Suspense>
  );
}
