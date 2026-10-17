import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { AuditView } from '@/panel/features/audit/presentation/audit-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('audit') };
}

export default function AuditPage() {
  // The view reads its options from the URL.
  return (
    <Suspense>
      <AuditView />
    </Suspense>
  );
}
