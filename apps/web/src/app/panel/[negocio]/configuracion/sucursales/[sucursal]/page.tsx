import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { BranchDetailView } from '@/panel/features/branches/presentation/branch-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('branches') };
}

export default async function BranchPage({ params }: PageProps<'/panel/[negocio]/configuracion/sucursales/[sucursal]'>) {
  const { sucursal } = await params;
  return <BranchDetailView branchId={sucursal} />;
}
