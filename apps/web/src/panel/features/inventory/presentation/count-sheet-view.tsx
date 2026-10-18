'use client';

import { Button, Switch } from '@cumavi-pos/ui';
import { ArrowLeft, Printer } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useDateTime } from '@/panel/shared/use-date-time';
import type { InventoryCount } from '../domain/count';
import { useBranchNames } from './transfers-view';
import { useCount } from './use-inventory';

/** Sheet to count on paper (A4): one row per variant with room to write what was found. */
export function CountSheetView({ countId }: { countId: string }) {
  const count = useCount(countId);
  return (
    <RequirePermission anyOf={['stock.count', 'stock.count_apply']}>
      {count.isPending ? (
        <PageSkeleton blocks={1} />
      ) : count.isError ? (
        <LoadError error={count.error} onRetry={() => count.refetch()} />
      ) : (
        <CountSheet count={count.data} />
      )}
    </RequirePermission>
  );
}

function CountSheet({ count }: { count: InventoryCount }) {
  const t = useTranslations('panel.inventory.countSheet');
  const { business } = useActiveBusiness();
  const branchName = useBranchNames();
  const dateTime = useDateTime();
  // A blind sheet by default: people count what they see, not what the system says.
  const [withExpected, setWithExpected] = useState(false);
  const lines = [...count.lines].sort(
    (a, b) => a.productName.localeCompare(b.productName, 'es') || a.variantLabel.localeCompare(b.variantLabel, 'es'),
  );

  return (
    <div className="flex flex-col gap-5">
      <style>{'@page { size: A4; margin: 12mm; }'}</style>
      <div className="flex flex-wrap items-center gap-3 print:hidden">
        <Link
          href={`/panel/${business.slug}/inventario/conteos/${count.id}/`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {t('back', { number: count.number })}
        </Link>
        <div className="flex-1" />
        <Switch checked={withExpected} onCheckedChange={setWithExpected} label={t('withExpected')} />
        <Button size="sm" onClick={() => window.print()}>
          <Printer className="size-4" />
          {t('print')}
        </Button>
      </div>

      <article className="mx-auto w-full max-w-[190mm] rounded-2xl bg-white p-8 text-[13px] text-black shadow-sm print:rounded-none print:p-0 print:shadow-none">
        <header className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-xl font-bold">{t('title', { number: count.number })}</h1>
            <p>{`${business.name} · ${branchName(count.branchId)}`}</p>
            <p>{count.categoryName ?? t('allProducts')}</p>
          </div>
          <div className="text-right">
            <p>{t('started', { date: dateTime(count.createdAt) })}</p>
            <p>{t('lines', { count: lines.length })}</p>
          </div>
        </header>
        <table className="mt-6 w-full border-collapse">
          <thead>
            <tr className="border-b-2 border-black text-left text-[11px] uppercase">
              <th className="w-8 py-1.5 pr-2">#</th>
              <th className="py-1.5 pr-2">{t('columns.product')}</th>
              <th className="py-1.5 pr-2">{t('columns.code')}</th>
              {withExpected && <th className="w-16 py-1.5 pr-2 text-right">{t('columns.expected')}</th>}
              <th className="w-24 py-1.5 text-center">{t('columns.counted')}</th>
            </tr>
          </thead>
          <tbody>
            {lines.map((line, index) => (
              <tr key={line.id} className="border-b border-black/20 align-top break-inside-avoid">
                <td className="py-2 pr-2">{index + 1}</td>
                <td className="py-2 pr-2">
                  {line.productName}
                  {line.variantLabel && <span className="block text-[11px] opacity-70">{line.variantLabel}</span>}
                </td>
                <td className="py-2 pr-2 font-mono text-[11px]">{line.sku ?? line.barcode ?? ''}</td>
                {withExpected && <td className="py-2 pr-2 text-right tabular-nums">{line.expected}</td>}
                <td className="py-2">
                  <span className="block h-6 border-b border-black" />
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <footer className="mt-12 grid grid-cols-2 gap-10 text-center text-[11px]">
          <p className="border-t border-black pt-2">{t('countedBy')}</p>
          <p className="border-t border-black pt-2">{t('checkedBy')}</p>
        </footer>
      </article>
    </div>
  );
}
