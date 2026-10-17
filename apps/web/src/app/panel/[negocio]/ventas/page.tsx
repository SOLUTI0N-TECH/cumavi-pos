import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { SalesView } from '@/panel/features/sales/presentation/sales-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.sales');
  return { title: t('title') };
}

export default function SalesPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <SalesView />
    </Suspense>
  );
}
