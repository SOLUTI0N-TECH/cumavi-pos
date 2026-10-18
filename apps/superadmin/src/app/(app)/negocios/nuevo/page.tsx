import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { RegisterBusinessView } from '@/features/businesses/presentation/register-business-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('registration');
  return { title: t('title') };
}

export default function RegisterBusinessPage() {
  return (
    <RequirePermission anyOf={['platform.businesses.create']}>
      <RegisterBusinessView />
    </RequirePermission>
  );
}
