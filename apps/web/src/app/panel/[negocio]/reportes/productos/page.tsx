import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { ProductsReportView } from '@/panel/features/reports/presentation/products-report-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.reports.tabs');
  return { title: t('products') };
}

export default function ProductsReportPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <ProductsReportView />
    </Suspense>
  );
}
