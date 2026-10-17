'use client';

import { buttonClasses, PageHeader } from '@cumavi-pos/ui';
import { Plus } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import type { ReactNode } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { SectionTabs } from '@/panel/shared/section-tabs';
import type { PurchasePaymentStatus, PurchaseStatus } from '../domain/purchase';

type PurchasesTab = 'orders' | 'suppliers' | 'payables';

const TABS: readonly { key: PurchasesTab; path: string }[] = [
  { key: 'orders', path: '' },
  { key: 'suppliers', path: 'proveedores/' },
  { key: 'payables', path: 'por-pagar/' },
];

export const purchaseTones: Record<PurchaseStatus, 'neutral' | 'info' | 'warning' | 'success' | 'error'> = {
  draft: 'neutral',
  confirmed: 'info',
  partially_received: 'warning',
  received: 'success',
  cancelled: 'error',
};

export const paymentTones: Record<PurchasePaymentStatus, 'neutral' | 'warning' | 'success' | 'error'> = {
  unpaid: 'error',
  partial: 'warning',
  paid: 'success',
};

/** Header of the Compras pages: tabs and "Nueva orden" (purchase.create). */
export function PurchasesLayout({ description, children }: { description?: string; children: ReactNode }) {
  const t = useTranslations('panel.purchases');
  const { business, can } = useActiveBusiness();
  const base = `/panel/${business.slug}/compras/`;

  return (
    <>
      <PageHeader
        title={t('title')}
        description={description}
        actions={
          can('purchase.create') && (
            <Link href={`${base}nueva/`} className={buttonClasses('primary', 'sm')}>
              <Plus className="size-4" />
              {t('newOrder')}
            </Link>
          )
        }
      />
      <SectionTabs
        label={t('tabsLabel')}
        tabs={TABS.map((tab) => ({ key: tab.key, href: `${base}${tab.path}`, label: t(`tabs.${tab.key}`) }))}
      />
      {children}
    </>
  );
}
