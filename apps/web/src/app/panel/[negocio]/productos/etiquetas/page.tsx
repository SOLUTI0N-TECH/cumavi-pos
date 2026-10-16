import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { LabelsView } from '@/panel/features/catalog/presentation/labels-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.catalog.labels');
  return { title: t('title') };
}

export default function LabelsPage() {
  // The view reads its filters from the URL.
  return (
    <Suspense>
      <LabelsView />
    </Suspense>
  );
}
