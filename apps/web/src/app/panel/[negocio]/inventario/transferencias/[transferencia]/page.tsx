import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { TransferDetailView } from '@/panel/features/inventory/presentation/transfer-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.tabs');
  return { title: t('transfers') };
}

export default async function TransferPage({ params }: PageProps<'/panel/[negocio]/inventario/transferencias/[transferencia]'>) {
  const { transferencia } = await params;
  return <TransferDetailView transferId={transferencia} />;
}
