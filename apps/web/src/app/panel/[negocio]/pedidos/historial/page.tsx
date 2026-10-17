import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { OrdersHistoryView } from '@/panel/features/orders/presentation/orders-history-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.orders.tabs');
  return { title: t('history') };
}

export default function OrdersHistoryPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <OrdersHistoryView />
    </Suspense>
  );
}
