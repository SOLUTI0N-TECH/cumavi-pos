'use client';

import { buttonClasses, PageHeader } from '@cumavi-pos/ui';
import { PackagePlus, SlidersHorizontal } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import type { Permission } from '@/panel/features/session/domain/permission-catalog';
import { SectionTabs } from '@/panel/shared/section-tabs';

type InventoryTab = 'stock' | 'restock' | 'movements' | 'transfers' | 'counts';

const TABS: readonly { key: InventoryTab; path: string; anyOf: readonly Permission[] }[] = [
  { key: 'stock', path: '', anyOf: ['product.view'] },
  { key: 'restock', path: 'reposicion/', anyOf: ['stock.adjust', 'purchase.create'] },
  { key: 'movements', path: 'movimientos/', anyOf: ['stock.movements_view'] },
  { key: 'transfers', path: 'transferencias/', anyOf: ['stock.movements_view', 'stock.transfer_send', 'stock.transfer_receive'] },
  { key: 'counts', path: 'conteos/', anyOf: ['stock.count', 'stock.count_apply'] },
];

/** Header of the Inventario pages: tabs by permission and the "Ingreso" / "Ajuste" shortcuts. */
export function InventoryLayout({ description, children }: { description?: string; children: ReactNode }) {
  const t = useTranslations('panel.inventory');
  const { business, can } = useActiveBusiness();
  const base = `/panel/${business.slug}/inventario/`;
  const tabs = TABS.filter((tab) => tab.anyOf.some((permission) => can(permission)));

  return (
    <>
      <PageHeader
        title={t('title')}
        description={description}
        actions={
          <>
            {can('stock.adjust') && (
              <Link href={`${base}ajuste/`} className={buttonClasses('secondary', 'sm')}>
                <SlidersHorizontal className="size-4" />
                {t('actions.adjust')}
              </Link>
            )}
            {can('stock.receive') && (
              <Link href={`${base}ingreso/`} className={buttonClasses('primary', 'sm')}>
                <PackagePlus className="size-4" />
                {t('actions.receive')}
              </Link>
            )}
          </>
        }
      />
      {tabs.length > 1 && (
        <SectionTabs
          label={t('tabsLabel')}
          tabs={tabs.map((tab) => ({ key: tab.key, href: `${base}${tab.path}`, label: t(`tabs.${tab.key}`) }))}
        />
      )}
      {children}
    </>
  );
}
