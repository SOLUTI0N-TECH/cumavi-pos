import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PurchaseFormView } from '@/panel/features/purchases/presentation/purchase-form-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.purchases.form');
  return { title: t('newTitle') };
}

export default function NewPurchasePage() {
  // `?proveedor=` preselects the supplier.
  return (
    <Suspense>
      <PurchaseFormView orderId={null} />
    </Suspense>
  );
}
