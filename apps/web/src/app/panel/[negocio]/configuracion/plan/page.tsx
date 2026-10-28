import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PlanView } from '@/panel/features/subscription/presentation/plan-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('plan') };
}

export default function PlanPage() {
  return <PlanView />;
}
