import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SaleDetailView } from '@/panel/features/sales/presentation/sale-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.sales');
  return { title: t('title') };
}

export default async function SalePage({ params }: PageProps<'/panel/[negocio]/ventas/[venta]'>) {
  const { venta } = await params;
  return <SaleDetailView saleId={venta} />;
}
