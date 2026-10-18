import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { CountSheetView } from '@/panel/features/inventory/presentation/count-sheet-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.countSheet');
  return { title: t('pageTitle') };
}

export default async function CountSheetPage({ params }: PageProps<'/panel/[negocio]/inventario/conteos/[conteo]/hoja'>) {
  const { conteo } = await params;
  return <CountSheetView countId={conteo} />;
}
