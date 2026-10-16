'use client';

import { StatusPill } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';

import type { StockLevel } from '../domain/product';

const tones = { ok: 'success', low: 'warning', out: 'error' } as const;

/** Stock of the active branch with its level: "12 en stock", "Stock bajo · 3", "Agotado". */
export function StockPill({ level, stock }: { level: StockLevel; stock: number }) {
  const t = useTranslations('panel.catalog.products.stockLevels');
  return (
    <StatusPill tone={tones[level]} dot className="whitespace-nowrap">
      {t(level, { count: stock })}
    </StatusPill>
  );
}
