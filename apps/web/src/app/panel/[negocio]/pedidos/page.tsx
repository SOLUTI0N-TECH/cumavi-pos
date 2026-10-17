import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { OrdersBoardView } from '@/panel/features/orders/presentation/orders-board-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.orders');
  return { title: t('title') };
}

export default function OrdersPage() {
  return <OrdersBoardView />;
}
