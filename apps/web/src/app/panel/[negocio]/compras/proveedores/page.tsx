import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { SuppliersView } from '@/panel/features/purchases/presentation/suppliers-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.purchases.tabs');
  return { title: t('suppliers') };
}

export default function SuppliersPage() {
  return (
    <Suspense>
      <SuppliersView />
    </Suspense>
  );
}
