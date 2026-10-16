import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { StockEntryView } from '@/panel/features/inventory/presentation/stock-entry-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.inventory.entry.receipt');
  return { title: t('title') };
}

export default function ReceiptPage() {
  return <StockEntryView kind="receipt" />;
}
