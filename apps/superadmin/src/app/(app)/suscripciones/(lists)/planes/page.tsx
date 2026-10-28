import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PlansView } from '@/features/subscriptions/presentation/plans-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('subscriptions');
  return { title: t('pageTitle', { tab: t('tabs.plans') }) };
}

export default function PlansPage() {
  return <PlansView />;
}
