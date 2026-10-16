'use client';

import {
  Button,
  Card,
  CardHeader,
  EmptyState,
  formatMoney,
  Input,
  PageHeader,
  SearchField,
  Switch,
} from '@cumavi-pos/ui';
import { useQueries } from '@tanstack/react-query';
import JsBarcode from 'jsbarcode';
import { ArrowLeft, Printer, Tag, X } from 'lucide-react';
import Link from 'next/link';
import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useRef, useState } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { panelKeys } from '@/panel/shared/query-keys';
import { productsRepository } from '../data';
import { expandLabels, type LabelItem, labelItems } from '../domain/labels';
import type { Product } from '../domain/product';
import { ProductThumb } from './products-view';
import { useProducts } from './use-catalog';

const MAX_PRODUCTS = 50;

/** Etiquetas (N2): Code 128 labels of the chosen products, printed from the browser. */
export function LabelsView() {
  const t = useTranslations('panel.catalog.labels');
  const { api, business, branch } = useActiveBusiness();
  const router = useRouter();
  const pathname = usePathname();
  const params = useSearchParams();
  const ids = useMemo(
    () => [...new Set((params.get('ids') ?? '').split(',').filter(Boolean))].slice(0, MAX_PRODUCTS),
    [params],
  );
  const repository = useMemo(() => productsRepository(api, business.id, branch?.id ?? null), [api, business.id, branch?.id]);
  const products = useQueries({
    queries: ids.map((id) => ({
      queryKey: panelKeys.product(business.id, branch?.id ?? null, id),
      queryFn: () => repository.get(id),
    })),
  });

  const setIds = (next: string[]) => {
    const search = next.length ? `?ids=${next.join(',')}` : '';
    router.replace(`${pathname}${search}`, { scroll: false });
  };
  const loaded = products.map((query) => query.data).filter((product): product is Product => Boolean(product));
  const failed = products.find((query) => query.isError);

  return (
    <RequirePermission anyOf={['product.view']}>
      <div className="print:hidden">
        <Link
          href={`/panel/${business.slug}/productos/`}
          className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary"
        >
          <ArrowLeft className="size-4" />
          {t('back')}
        </Link>
        <PageHeader title={t('title')} description={t('description')} />
        <AddProduct onAdd={(id) => !ids.includes(id) && setIds([...ids, id])} />
      </div>
      {products.some((query) => query.isPending) ? (
        <PageSkeleton blocks={1} />
      ) : failed ? (
        <LoadError error={failed.error} onRetry={() => failed.refetch()} />
      ) : loaded.length === 0 ? (
        <EmptyState icon={<Tag className="size-7" />} title={t('title')} message={t('empty')} className="print:hidden" />
      ) : (
        <LabelsEditor products={loaded} onRemove={(id) => setIds(ids.filter((other) => other !== id))} />
      )}
    </RequirePermission>
  );
}

function AddProduct({ onAdd }: { onAdd: (id: string) => void }) {
  const t = useTranslations('panel.catalog.labels');
  const common = useTranslations('panel.common');
  const [text, setText] = useState('');
  const q = text.trim();
  const results = useProducts({ q: q.length >= 2 ? q : undefined, page: 1, limit: 6 });

  return (
    <div className="relative mb-5 max-w-xl">
      <SearchField
        value={text}
        onValueChange={setText}
        label={t('searchLabel')}
        placeholder={t('searchPlaceholder')}
        clearLabel={common('clearSearch')}
      />
      {q.length >= 2 && results.data && (
        <ul className="absolute inset-x-0 top-full z-30 mt-1 overflow-hidden rounded-xl border border-divider bg-surface shadow-lg">
          {results.data.items.length === 0 ? (
            <li className="px-4 py-3 text-sm text-secondary">{t('noResults')}</li>
          ) : (
            results.data.items.map((product) => (
              <li key={product.id}>
                <button
                  type="button"
                  onClick={() => {
                    onAdd(product.id);
                    setText('');
                  }}
                  className="flex w-full items-center gap-3 px-4 py-2 text-left hover:bg-surface-muted"
                >
                  <ProductThumb url={product.imageUrl} className="size-9 shrink-0 rounded-md border border-divider object-cover" />
                  <span className="flex min-w-0 flex-col">
                    <span className="truncate font-semibold">{product.name}</span>
                    {product.sku && <span className="text-[13px] text-secondary">{product.sku}</span>}
                  </span>
                </button>
              </li>
            ))
          )}
        </ul>
      )}
    </div>
  );
}

function LabelsEditor({ products, onRemove }: { products: Product[]; onRemove: (id: string) => void }) {
  const t = useTranslations('panel.catalog.labels');
  const items = useMemo(() => products.flatMap(labelItems), [products]);
  const [quantities, setQuantities] = useState<Record<string, number>>({});
  const [showPrice, setShowPrice] = useState(true);
  // Items added later start with one label.
  const quantityOf = (item: LabelItem) => quantities[item.key] ?? (item.code ? 1 : 0);
  const effective = Object.fromEntries(items.map((item) => [item.key, quantityOf(item)]));
  const labels = expandLabels(items, effective);

  return (
    <div className="grid gap-5 lg:grid-cols-[minmax(0,1fr)_minmax(0,1fr)] print:block">
      <Card className="print:hidden">
        <CardHeader title={t('total', { count: labels.length })} />
        <div className="mb-4 flex flex-wrap gap-2">
          <Button
            size="sm"
            variant="secondary"
            onClick={() => setQuantities(Object.fromEntries(items.map((item) => [item.key, item.code ? 1 : 0])))}
          >
            {t('oneEach')}
          </Button>
          <Button
            size="sm"
            variant="secondary"
            onClick={() =>
              setQuantities(Object.fromEntries(items.map((item) => [item.key, item.code ? Math.max(0, item.stock) : 0])))
            }
          >
            {t('useStock')}
          </Button>
        </div>
        <ul className="flex flex-col divide-y divide-divider-soft">
          {products.map((product) => (
            <li key={product.id} className="py-3">
              <div className="mb-2 flex items-center justify-between gap-2">
                <span className="truncate font-semibold">{product.name}</span>
                <Button
                  size="sm"
                  variant="ghost"
                  aria-label={t('remove', { name: product.name })}
                  title={t('remove', { name: product.name })}
                  onClick={() => onRemove(product.id)}
                  className="size-8 px-0"
                >
                  <X className="size-4" />
                </Button>
              </div>
              <ul className="flex flex-col gap-2">
                {labelItems(product).map((item) => (
                  <li key={item.key} className="flex items-center gap-3">
                    <span className="flex min-w-0 flex-1 flex-col text-sm">
                      <span className="truncate">{item.variant || product.name}</span>
                      <span className={item.code ? 'text-secondary' : 'text-error-text'}>
                        {item.code ?? t('noCodeHint')}
                      </span>
                    </span>
                    <Input
                      type="number"
                      min={0}
                      max={500}
                      className="h-9 w-20 px-3 text-sm"
                      aria-label={t('quantity', { name: item.variant ? `${item.name} ${item.variant}` : item.name })}
                      disabled={!item.code}
                      value={quantityOf(item)}
                      onChange={(event) =>
                        setQuantities((current) => ({
                          ...current,
                          [item.key]: Math.max(0, Math.min(500, Number.parseInt(event.target.value || '0', 10) || 0)),
                        }))
                      }
                    />
                  </li>
                ))}
              </ul>
            </li>
          ))}
        </ul>
        <Switch className="mt-4" checked={showPrice} onCheckedChange={setShowPrice} label={t('showPrice')} />
        <Button className="mt-5 w-full" disabled={labels.length === 0} onClick={() => window.print()}>
          <Printer className="size-4" />
          {t('print')}
        </Button>
      </Card>

      <section aria-label={t('preview')} className="min-w-0">
        <p className="mb-2 text-sm font-semibold text-secondary print:hidden">{t('preview')}</p>
        <div className="flex flex-wrap content-start gap-2 rounded-2xl border border-divider bg-surface p-3 print:gap-0 print:border-0 print:p-0">
          {labels.map((item, index) => (
            <LabelCard key={`${item.key}-${index}`} item={item} showPrice={showPrice} />
          ))}
        </div>
      </section>
    </div>
  );
}

/** 50 × 30 mm, the most common roll size; on A4 they wrap in rows. */
function LabelCard({ item, showPrice }: { item: LabelItem; showPrice: boolean }) {
  return (
    <div className="flex h-[30mm] w-[50mm] break-inside-avoid flex-col items-center justify-between overflow-hidden rounded-md border border-dashed border-border-soft bg-white px-[2mm] py-[1.5mm] text-black print:rounded-none print:border-transparent">
      <span className="w-full truncate text-center text-[9pt] leading-tight font-semibold">
        {item.name}
        {item.variant && <span className="font-normal"> · {item.variant}</span>}
      </span>
      <Barcode code={item.code!} />
      {showPrice && <span className="text-[10pt] leading-none font-bold">{formatMoney(item.price)}</span>}
    </div>
  );
}

/** Code 128 reads any SKU or EAN as text, so every scanner in the POS finds it (PRO-R7). */
function Barcode({ code }: { code: string }) {
  const svg = useRef<SVGSVGElement>(null);
  useEffect(() => {
    if (!svg.current) return;
    JsBarcode(svg.current, code, {
      format: 'CODE128',
      height: 34,
      width: 1.3,
      margin: 0,
      fontSize: 11,
      textMargin: 1,
      background: 'transparent',
    });
  }, [code]);
  return <svg ref={svg} role="img" aria-label={code} className="max-h-[17mm] max-w-full" />;
}
