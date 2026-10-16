'use client';

import { type MembershipBranch } from '@cumavi-pos/api-client';
import { Button, Card, CardHeader, formatMoney, Input } from '@cumavi-pos/ui';
import { useTranslations } from 'next-intl';
import { useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import { type BranchPrice, type Product, variantLabel } from '../domain/product';
import { type DraftErrors, parseAmount, type ProductDraft, stockKeys } from '../domain/product-draft';
import { useBranchPrices, useProductMutations } from './use-catalog';

/** Grid of quantities: one row per variant (or the product), one column per branch. */
function QuantityGrid({
  rows,
  branches,
  value,
  onChange,
  firstColumn,
  ariaLabel,
  placeholder,
  invalid,
  inputMode,
}: {
  rows: { key: string; label: string }[];
  branches: MembershipBranch[];
  value: (branchId: string, key: string) => string;
  onChange: (branchId: string, key: string, value: string) => void;
  firstColumn: string;
  ariaLabel: (branch: MembershipBranch, row: { key: string; label: string }) => string;
  placeholder?: (branchId: string, key: string) => string;
  invalid?: (branchId: string, key: string) => boolean;
  inputMode: 'numeric' | 'decimal';
}) {
  return (
    <div className="overflow-x-auto rounded-xl border border-divider">
      <table className="w-full border-collapse text-left text-sm">
        <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
          <tr>
            <th className="px-3 py-2">{firstColumn}</th>
            {branches.map((branch) => (
              <th key={branch.id} className="px-3 py-2 whitespace-nowrap">
                {branch.name}
              </th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-divider-soft">
          {rows.map((row) => (
            <tr key={row.key}>
              <td className="px-3 py-2 font-semibold whitespace-nowrap">{row.label}</td>
              {branches.map((branch) => (
                <td key={branch.id} className="px-3 py-2">
                  <Input
                    className="h-9 w-28 px-3 text-sm"
                    inputMode={inputMode}
                    aria-label={ariaLabel(branch, row)}
                    value={value(branch.id, row.key)}
                    placeholder={placeholder?.(branch.id, row.key) ?? '0'}
                    invalid={invalid?.(branch.id, row.key)}
                    onChange={(event) => onChange(branch.id, row.key, event.target.value)}
                  />
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

/** PRO-R10: units on hand when the product is created, per branch (`initial` movements). */
export function InitialStockCard({
  draft,
  onChange,
  errors,
}: {
  draft: ProductDraft;
  onChange: (draft: ProductDraft) => void;
  errors: DraftErrors;
}) {
  const t = useTranslations('panel.catalog.form');
  const validationText = useValidationText();
  const { branches, canIn } = useActiveBusiness();
  // Initial stock is an inventory entry: only in branches where the member receives stock.
  const allowed = branches.filter((branch) => canIn('stock.receive', branch.id) || canIn('stock.adjust', branch.id));
  if (allowed.length === 0) return null;
  const rows = stockKeys(draft).map((row) => ({ key: row.key, label: row.label || draft.name || t('variantColumn') }));
  if (draft.hasVariants && rows.length === 0) return null;

  return (
    <Card>
      <CardHeader title={t('stockTitle')} description={t('stockHint')} />
      <QuantityGrid
        rows={rows}
        branches={allowed}
        firstColumn={t('variantColumn')}
        inputMode="numeric"
        ariaLabel={(branch, row) => `${t('stockIn', { branch: branch.name })} ${row.label}`}
        value={(branchId, key) => draft.initialStock[branchId]?.[key] ?? ''}
        invalid={(branchId, key) => {
          const quantity = draft.initialStock[branchId]?.[key]?.trim() ?? '';
          return Boolean(quantity) && !/^\d+$/.test(quantity);
        }}
        onChange={(branchId, key, value) =>
          onChange({
            ...draft,
            initialStock: { ...draft.initialStock, [branchId]: { ...draft.initialStock[branchId], [key]: value } },
          })
        }
      />
      {errors.initialStock && (
        <p className="mt-2 text-[13px] text-error-text" role="alert">
          {validationText(errors.initialStock)}
        </p>
      )}
    </Card>
  );
}

const PRODUCT_ROW = 'product';
const cellKey = (branchId: string, rowKey: string) => `${branchId}|${rowKey}`;

/**
 * PRO-R9: own price per branch for the product or a variant; empty uses the
 * base price. Each branch is saved with `PUT /branches/{id}/prices`.
 */
export function BranchPricesCard({ product }: { product: Product }) {
  const { branches, canIn } = useActiveBusiness();
  const allowed = branches.filter((branch) => canIn('product.branch_price', branch.id));
  const prices = useBranchPrices(product.id, allowed.length > 0);
  if (allowed.length === 0 || !prices.data) return null;
  return <BranchPricesForm key={JSON.stringify(prices.data)} product={product} branches={allowed} saved={prices.data} />;
}

function BranchPricesForm({
  product,
  branches,
  saved,
}: {
  product: Product;
  branches: MembershipBranch[];
  saved: BranchPrice[];
}) {
  const t = useTranslations('panel.catalog.branchPrices');
  const validationText = useValidationText();
  const errorText = useErrorText();
  const { setBranchPrices } = useProductMutations();
  const initial = Object.fromEntries(
    saved.map((price) => [cellKey(price.branchId, price.variantId ?? PRODUCT_ROW), String(price.price)]),
  );
  const [values, setValues] = useState<Record<string, string>>(initial);
  const rows = [
    { key: PRODUCT_ROW, label: t('product') },
    ...product.variants
      .filter((variant) => variant.isActive)
      .map((variant) => ({ key: variant.id, label: variantLabel(product.options, variant.optionValues) })),
  ];
  const fallback = (branchId: string, key: string) => {
    if (key === PRODUCT_ROW) return product.salePrice;
    const productPrice = values[cellKey(branchId, PRODUCT_ROW)];
    const variantPrice = product.variants.find((variant) => variant.id === key)?.price;
    return productPrice?.trim() ? parseAmount(productPrice) : (variantPrice ?? product.salePrice);
  };
  const invalid = (key: string) => Boolean(values[key]?.trim()) && !(parseAmount(values[key]!) > 0);
  const changed = Object.keys({ ...initial, ...values }).filter(
    (key) => (initial[key] ?? '').trim() !== (values[key] ?? '').trim(),
  );
  const [busy, setBusy] = useState(false);

  async function save() {
    if (changed.some(invalid)) return;
    setBusy(true);
    try {
      const byBranch = new Map<string, { productId: string; variantId: string | null; price: number | null }[]>();
      for (const key of changed) {
        const [branchId, rowKey] = key.split('|') as [string, string];
        const raw = values[key]?.trim() ?? '';
        byBranch.set(branchId, [
          ...(byBranch.get(branchId) ?? []),
          {
            productId: product.id,
            variantId: rowKey === PRODUCT_ROW ? null : rowKey,
            price: raw ? parseAmount(raw) : null,
          },
        ]);
      }
      for (const [branchId, entries] of byBranch) await setBranchPrices.mutateAsync({ branchId, entries });
      toast.success(t('saved'));
    } catch (error) {
      toast.error(errorText(error));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Card>
      <CardHeader title={t('title')} description={t('description')} />
      <QuantityGrid
        rows={rows}
        branches={branches}
        firstColumn={t('variant')}
        inputMode="decimal"
        ariaLabel={(branch, row) => `${t('title')} ${branch.name} ${row.label}`}
        value={(branchId, key) => values[cellKey(branchId, key)] ?? ''}
        placeholder={(branchId, key) => formatMoney(fallback(branchId, key)).replace('Bs ', '')}
        invalid={(branchId, key) => invalid(cellKey(branchId, key))}
        onChange={(branchId, key, value) => setValues((current) => ({ ...current, [cellKey(branchId, key)]: value }))}
      />
      {changed.some(invalid) && (
        <p className="mt-2 text-[13px] text-error-text" role="alert">
          {validationText('invalidSalePrice')}
        </p>
      )}
      {changed.length > 0 && (
        <div className="mt-4 flex justify-end gap-2">
          <Button size="sm" variant="ghost" disabled={busy} onClick={() => setValues(initial)}>
            {t('discard')}
          </Button>
          <Button size="sm" loading={busy} onClick={save}>
            {t('save')}
          </Button>
        </div>
      )}
    </Card>
  );
}
