import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { InventoryReportView } from '@/panel/features/reports/presentation/inventory-report-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.reports');
  return { title: t('pageTitle', { tab: t('tabs.inventory') }) };
}

export default function InventoryReportPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <InventoryReportView />
    </Suspense>
  );
}
