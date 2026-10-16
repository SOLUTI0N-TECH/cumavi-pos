import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { PaymentMethodsView } from '@/panel/features/payment-methods/presentation/payment-methods-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.settings.tabs');
  return { title: t('paymentMethods') };
}

export default function PaymentMethodsPage() {
  return <PaymentMethodsView />;
}
