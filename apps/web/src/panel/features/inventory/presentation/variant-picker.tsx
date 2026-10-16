'use client';

import { cn, SearchField } from '@cumavi-pos/ui';
import { ScanBarcode } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { normalizeCode } from '@/panel/features/catalog/domain/codes';
import { ProductThumb } from '@/panel/features/catalog/presentation/products-view';
import { useErrorText } from '@/panel/shared/use-error-text';
import type { StockRow } from '../domain/stock';
import { useInventoryRepository, useStock } from './use-inventory';

const RESULTS = 8;

/**
 * Search box for the stock forms. A USB barcode reader types the code and
 * Enter: an exact SKU or barcode adds the variant at once, like the POS.
 */
export function VariantPicker({ onPick, autoFocus = true }: { onPick: (row: StockRow) => void; autoFocus?: boolean }) {
  const t = useTranslations('panel.inventory.picker');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const { repository } = useInventoryRepository();
  const input = useRef<HTMLInputElement>(null);
  const [text, setText] = useState('');
  const [debounced, setDebounced] = useState('');
  const [highlight, setHighlight] = useState(0);
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);

  useEffect(() => {
    const timer = window.setTimeout(() => setDebounced(text.trim()), 200);
    return () => window.clearTimeout(timer);
  }, [text]);
  const results = useStock({ q: debounced, page: 1, limit: RESULTS }, { enabled: debounced.length >= 2 });
  const items = debounced.length >= 2 && debounced === text.trim() ? (results.data?.items ?? []) : [];

  function pick(row: StockRow) {
    onPick(row);
    setText('');
    setDebounced('');
    setHighlight(0);
    input.current?.focus();
  }

  async function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'ArrowDown' || event.key === 'ArrowUp') {
      event.preventDefault();
      if (items.length) setHighlight((current) => (current + (event.key === 'ArrowDown' ? 1 : items.length - 1)) % items.length);
      return;
    }
    if (event.key === 'Escape') {
      setOpen(false);
      return;
    }
    if (event.key !== 'Enter') return;
    event.preventDefault();
    const typed = text.trim();
    if (!typed) return;
    if (items.length && typed === debounced) {
      pick(items[Math.min(highlight, items.length - 1)]!);
      return;
    }
    // A scanner is faster than the debounce: look the code up right away.
    setBusy(true);
    try {
      const { items: found } = await repository.listStock({ q: typed, page: 1, limit: RESULTS });
      const code = normalizeCode(typed);
      const exact = found.find((row) => row.sku === code || row.barcode === code);
      if (exact || found.length === 1) pick((exact ?? found[0])!);
      else if (found.length === 0) toast.error(t('notFound', { code: typed }));
      else setDebounced(typed);
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="relative">
      <SearchField
        ref={input}
        value={text}
        onValueChange={(value) => {
          setText(value);
          setHighlight(0);
          setOpen(true);
        }}
        onFocus={() => setOpen(true)}
        onBlur={() => setOpen(false)}
        onKeyDown={onKeyDown}
        label={t('label')}
        placeholder={t('placeholder')}
        clearLabel={common('clearSearch')}
        autoFocus={autoFocus}
        autoComplete="off"
        aria-busy={busy}
        aria-expanded={open && items.length > 0}
        aria-controls="variant-picker-results"
        role="combobox"
      />
      <p className="mt-1.5 flex items-center gap-1.5 text-[13px] text-secondary">
        <ScanBarcode className="size-4" />
        {t('scanHint')}
      </p>
      {open && text.trim().length >= 2 && debounced === text.trim() && results.data && (
        <ul
          id="variant-picker-results"
          role="listbox"
          className="absolute inset-x-0 top-12 z-30 max-h-96 overflow-y-auto rounded-xl border border-divider bg-surface shadow-lg"
        >
          {items.length === 0 ? (
            <li className="px-4 py-3 text-sm text-secondary">{t('noResults')}</li>
          ) : (
            items.map((row, index) => (
              <li key={row.variantId} role="option" aria-selected={index === highlight}>
                <button
                  type="button"
                  onMouseDown={(event) => event.preventDefault()}
                  onClick={() => pick(row)}
                  onMouseEnter={() => setHighlight(index)}
                  className={cn(
                    'flex w-full items-center gap-3 px-4 py-2 text-left',
                    index === highlight && 'bg-surface-muted',
                  )}
                >
                  <ProductThumb url={row.imageUrl} className="size-9 shrink-0 rounded-md border border-divider object-cover" />
                  <span className="flex min-w-0 flex-1 flex-col">
                    <span className="truncate font-semibold">
                      {row.productName}
                      {row.variantLabel && <span className="font-normal text-secondary"> · {row.variantLabel}</span>}
                    </span>
                    <span className="truncate text-[13px] text-secondary">{row.sku ?? row.barcode ?? ''}</span>
                  </span>
                  <span className="text-sm text-secondary tabular-nums">{t('inStock', { count: row.stock })}</span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}
