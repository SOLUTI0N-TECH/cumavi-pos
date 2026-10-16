import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { SessionsHistoryView } from '@/panel/features/cash/presentation/sessions-history-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.cash.tabs');
  return { title: t('history') };
}

export default function CashHistoryPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <SessionsHistoryView />
    </Suspense>
  );
}
