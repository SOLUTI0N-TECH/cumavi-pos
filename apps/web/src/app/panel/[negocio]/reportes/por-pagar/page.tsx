import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PayablesReportView } from '@/panel/features/reports/presentation/payables-report-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.reports');
  return { title: t('pageTitle', { tab: t('tabs.payables') }) };
}

export default function PayablesReportPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <PayablesReportView />
    </Suspense>
  );
}
