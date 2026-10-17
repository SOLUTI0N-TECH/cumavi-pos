import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ReceiptView } from '@/panel/features/sales/presentation/receipt-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.sales.receipt');
  return { title: t('title') };
}

export default async function ReceiptPage({ params }: PageProps<'/panel/[negocio]/ventas/[venta]/comprobante'>) {
  const { venta } = await params;
  return <ReceiptView saleId={venta} />;
}
