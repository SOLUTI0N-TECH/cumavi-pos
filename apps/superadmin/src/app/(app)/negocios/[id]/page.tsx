import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BusinessDetailView } from '@/features/businesses/presentation/business-detail-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('businessDetail');
  return { title: t('pageTitle') };
}

export default async function BusinessPage({ params }: PageProps<'/negocios/[id]'>) {
  const { id } = await params;
  return (
    <RequirePermission anyOf={['platform.businesses.view']}>
      <BusinessDetailView id={id} />
    </RequirePermission>
  );
}
