import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ProductFormView } from '@/panel/features/catalog/presentation/product-form-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.catalog.products');
  return { title: t('title') };
}

export default async function ProductPage({ params }: PageProps<'/panel/[negocio]/productos/[producto]'>) {
  const { producto } = await params;
  return <ProductFormView productId={producto} />;
}
