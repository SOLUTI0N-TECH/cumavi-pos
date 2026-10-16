import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';
import { Suspense } from 'react';

import { SessionDetailView } from '@/panel/features/cash/presentation/session-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.cash');
  return { title: t('title') };
}

export default async function CashSessionPage({ params }: PageProps<'/panel/[negocio]/caja/sesiones/[sesion]'>) {
  const { sesion } = await params;
  // The view reads the session's branch from the URL.
  return (
    <Suspense>
      <SessionDetailView sessionId={sesion} />
    </Suspense>
  );
}
