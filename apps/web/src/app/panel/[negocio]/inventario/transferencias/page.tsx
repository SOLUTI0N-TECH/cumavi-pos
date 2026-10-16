import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { TransfersView } from '@/panel/features/inventory/presentation/transfers-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.tabs');
  return { title: t('transfers') };
}

export default function TransfersPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <TransfersView />
    </Suspense>
  );
}
