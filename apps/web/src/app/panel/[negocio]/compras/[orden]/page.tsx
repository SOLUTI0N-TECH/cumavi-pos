import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PurchaseDetailView } from '@/panel/features/purchases/presentation/purchase-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.purchases');
  return { title: t('title') };
}

export default async function PurchasePage({ params }: PageProps<'/panel/[negocio]/compras/[orden]'>) {
  const { orden } = await params;
  return <PurchaseDetailView orderId={orden} />;
}
