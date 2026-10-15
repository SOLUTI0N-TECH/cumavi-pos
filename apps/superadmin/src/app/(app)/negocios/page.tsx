import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { BusinessesView } from '@/features/businesses/presentation/businesses-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('businesses');
  return { title: t('title') };
}

export default function BusinessesPage() {
  return (
    <RequirePermission anyOf={['platform.businesses.view']}>
      <Suspense>
        <BusinessesView />
      </Suspense>
    </RequirePermission>
  );
}
