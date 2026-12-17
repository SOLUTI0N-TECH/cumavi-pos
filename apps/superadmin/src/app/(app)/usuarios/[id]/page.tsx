import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { UserDetailView } from '@/features/users/presentation/user-detail-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('userDetail');
  return { title: t('pageTitle') };
}

export default async function UserPage({ params }: PageProps<'/usuarios/[id]'>) {
  const { id } = await params;
  return (
    <RequirePermission anyOf={['platform.users.view']} module="users">
      <UserDetailView id={id} />
    </RequirePermission>
  );
}
