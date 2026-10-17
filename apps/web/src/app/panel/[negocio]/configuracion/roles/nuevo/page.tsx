import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { RoleEditorView } from '@/panel/features/roles/presentation/role-editor-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.roles.editor');
  return { title: t('newTitle') };
}

export default function NewRolePage() {
  // The view reads its options from the URL.
  return (
    <Suspense>
      <RoleEditorView roleId={null} />
    </Suspense>
  );
}
