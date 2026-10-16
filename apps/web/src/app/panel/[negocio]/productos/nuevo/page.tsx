import type { Metadata } from 'next';
import { getTranslations } from 'next-intl/server';

import { ProductFormView } from '@/panel/features/catalog/presentation/product-form-view';

export async function generateMetadata(): Promise<Metadata> {
  const t = await getTranslations('panel.catalog.form');
  return { title: t('newTitle') };
}

export default function NewProductPage() {
  return <ProductFormView productId={null} />;
}
