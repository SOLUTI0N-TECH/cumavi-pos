import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { UsersView } from '@/features/users/presentation/users-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('users');
  return { title: t('title') };
}

export default function UsersPage() {
  return (
    <RequirePermission anyOf={['platform.users.view']} module="users">
      <Suspense>
        <UsersView />
      </Suspense>
    </RequirePermission>
  );
}
