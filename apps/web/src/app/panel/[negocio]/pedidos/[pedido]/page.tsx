import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { OrderDetailView } from '@/panel/features/orders/presentation/order-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.orders');
  return { title: t('title') };
}

export default async function OrderPage({ params }: PageProps<'/panel/[negocio]/pedidos/[pedido]'>) {
  const { pedido } = await params;
  return <OrderDetailView orderId={pedido} />;
}
