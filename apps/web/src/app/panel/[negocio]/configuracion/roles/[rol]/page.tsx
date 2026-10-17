import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { RoleEditorView } from '@/panel/features/roles/presentation/role-editor-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('roles') };
}

export default async function RolePage({ params }: PageProps<'/panel/[negocio]/configuracion/roles/[rol]'>) {
  const { rol } = await params;
  // The view reads its options from the URL.
  return (
    <Suspense>
      <RoleEditorView roleId={rol} />
    </Suspense>
  );
}
