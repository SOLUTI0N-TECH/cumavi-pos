import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { CustomerDetailView } from '@/panel/features/customers/presentation/customer-detail-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.customers.list');
  return { title: t('title') };
}

export default async function CustomerPage({ params }: PageProps<'/panel/[negocio]/clientes/[cliente]'>) {
  const { cliente } = await params;
  return <CustomerDetailView customerId={cliente} />;
}
