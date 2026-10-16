import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { OpenSessionsView } from '@/panel/features/cash/presentation/open-sessions-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.cash');
  return { title: t('title') };
}

export default function CashPage() {
  return <OpenSessionsView />;
}
