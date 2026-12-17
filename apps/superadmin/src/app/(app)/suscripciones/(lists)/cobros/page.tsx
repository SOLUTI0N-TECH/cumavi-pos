import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { InvoicesView } from '@/features/subscriptions/presentation/invoices-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('subscriptions');
  return { title: t('pageTitle', { tab: t('tabs.invoices') }) };
}

export default function InvoicesPage() {
  return (
    <RequirePermission anyOf={['platform.subscriptions.view']} module="subscriptions">
      <Suspense>
        <InvoicesView />
      </Suspense>
    </RequirePermission>
  );
}
