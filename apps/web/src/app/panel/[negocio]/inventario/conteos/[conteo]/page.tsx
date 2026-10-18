import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { CountDetailView } from '@/panel/features/inventory/presentation/count-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.tabs');
  return { title: t('counts') };
}

export default async function CountPage({ params }: PageProps<'/panel/[negocio]/inventario/conteos/[conteo]'>) {
  const { conteo } = await params;
  return <CountDetailView countId={conteo} />;
}
