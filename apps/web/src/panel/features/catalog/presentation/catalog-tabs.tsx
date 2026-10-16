'use client';

import { useTranslations } from 'next-intl';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { SectionTabs } from '@/panel/shared/section-tabs';

/** Productos | Categorías, shown only when the role can manage categories too. */
export function CatalogTabs() {
  const t = useTranslations('panel.catalog');
  const { business, can } = useActiveBusiness();
  if (!can('product.view') || !can('category.manage')) return null;
  const base = `/panel/${business.slug}/productos/`;
  return (
    <SectionTabs
      label={t('tabsLabel')}
      tabs={[
        { key: 'products', href: base, label: t('tabs.products') },
        { key: 'categories', href: `${base}categorias/`, label: t('tabs.categories') },
      ]}
    />
  );
}
