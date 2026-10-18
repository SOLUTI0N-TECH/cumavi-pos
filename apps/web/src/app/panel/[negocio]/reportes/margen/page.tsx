import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { MarginReportView } from '@/panel/features/reports/presentation/margin-report-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.reports');
  return { title: t('pageTitle', { tab: t('tabs.margin') }) };
}

export default function MarginReportPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <MarginReportView />
    </Suspense>
  );
}
