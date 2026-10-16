import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { TransferFormView } from '@/panel/features/inventory/presentation/transfer-form-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.transferForm');
  return { title: t('title') };
}

export default function NewTransferPage() {
  return <TransferFormView />;
}
