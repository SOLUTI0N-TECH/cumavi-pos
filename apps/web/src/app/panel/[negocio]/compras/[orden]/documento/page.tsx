import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PurchaseDocumentView } from '@/panel/features/purchases/presentation/purchase-document-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.purchases.document');
  return { title: t('pageTitle') };
}

export default async function PurchaseDocumentPage({ params }: PageProps<'/panel/[negocio]/compras/[orden]/documento'>) {
  const { orden } = await params;
  return <PurchaseDocumentView orderId={orden} />;
}
