import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { CustomersView } from '@/panel/features/customers/presentation/customers-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.customers.list');
  return { title: t('title') };
}

export default function CustomersPage() {
  // The view reads its search and order from the URL.
  return (
    <Suspense>
      <CustomersView />
    </Suspense>
  );
}
