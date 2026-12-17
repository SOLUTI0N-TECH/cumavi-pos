import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { SubscriptionsView } from '@/features/subscriptions/presentation/subscriptions-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('subscriptions');
  return { title: t('title') };
}

export default function SubscriptionsPage() {
  return (
    <RequirePermission anyOf={['platform.subscriptions.view']} module="subscriptions">
      <Suspense>
        <SubscriptionsView />
      </Suspense>
    </RequirePermission>
  );
}
