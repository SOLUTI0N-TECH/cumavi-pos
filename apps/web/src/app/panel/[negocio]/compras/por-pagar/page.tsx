import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { PayablesView } from '@/panel/features/purchases/presentation/payables-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.purchases.tabs');
  return { title: t('payables') };
}

export default function PayablesPage() {
  return (
    <Suspense>
      <PayablesView />
    </Suspense>
  );
}
