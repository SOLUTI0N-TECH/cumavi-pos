import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PurchaseFormView } from '@/panel/features/purchases/presentation/purchase-form-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.purchases');
  return { title: t('title') };
}

export default async function EditPurchasePage({ params }: PageProps<'/panel/[negocio]/compras/[orden]/editar'>) {
  const { orden } = await params;
  return <PurchaseFormView orderId={orden} />;
}
