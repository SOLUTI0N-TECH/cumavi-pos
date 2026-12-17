import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { SubscriptionDetailView } from '@/features/subscriptions/presentation/subscription-detail-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('subscriptionDetail');
  return { title: t('pageTitle') };
}

export default async function SubscriptionPage({ params }: PageProps<'/suscripciones/[id]'>) {
  const { id } = await params;
  return (
    <RequirePermission anyOf={['platform.subscriptions.view']} module="subscriptions">
      <SubscriptionDetailView businessId={id} />
    </RequirePermission>
  );
}
