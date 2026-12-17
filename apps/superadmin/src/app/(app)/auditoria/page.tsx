import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { AuditView } from '@/features/audit/presentation/audit-view';
import { RequirePermission } from '@/shared/require-permission';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('audit');
  return { title: t('title') };
}

export default function AuditPage() {
  return (
    <RequirePermission anyOf={['platform.audit.view']} module="audit">
      <Suspense>
        <AuditView />
      </Suspense>
    </RequirePermission>
  );
}
