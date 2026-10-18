import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { CashReportView } from '@/panel/features/reports/presentation/cash-report-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.reports');
  return { title: t('pageTitle', { tab: t('tabs.cash') }) };
}

export default function CashReportPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <CashReportView />
    </Suspense>
  );
}
