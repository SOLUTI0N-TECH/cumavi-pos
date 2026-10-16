'use client';

import { isApiError } from '@cumavi-pos/api-client';
import {
  Button,
  buttonClasses,
  Card,
  CardHeader,
  ConfirmDialog,
  EmptyState,
  Field,
  fieldMessageId,
  Input,
  Switch,
  Textarea,
} from '@cumavi-pos/ui';
import { Archive, ArchiveRestore, ArrowLeft, History, PackageX, Sparkles, Tag } from 'lucide-react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';
import { toast } from 'sonner';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { SelectField, TextField } from '@/panel/shared/form-fields';
import { LoadError, PageSkeleton, RequirePermission } from '@/panel/shared/list-states';
import { useErrorText } from '@/panel/shared/use-error-text';
import { useValidationText } from '@/panel/shared/use-validation-text';
import type { Category } from '../domain/category';
import { normalizeCode } from '../domain/codes';
import { marginOf, type Product } from '../domain/product';
import {
  costAbovePrice,
  type DraftErrors,
  draftFromProduct,
  draftToInput,
  emptyDraft,
  fillVariantSkus,
  parseAmount,
  type ProductDraft,
  validateDraft,
} from '../domain/product-draft';
import { ProductPhotos } from './product-photos';
import { ProductVariants } from './product-variants';
import { BranchPricesCard, InitialStockCard } from './stock-and-prices';
import { useCategories, useProduct, useProductMutations, useSuggestSku } from './use-catalog';

/** Nuevo producto (`productId` null) or the detail of a product. */
export function ProductFormView({ productId }: { productId: string | null }) {
  const t = useTranslations('panel.catalog.form');
  const { business } = useActiveBusiness();
  const categories = useCategories(true);
  const product = useProduct(productId);

  const loading = categories.isPending || (productId !== null && product.isPending);
  const failed = categories.isError ? categories : product.isError ? product : null;

  return (
    <RequirePermission anyOf={productId ? ['product.view'] : ['product.create']}>
      {loading ? (
        <PageSkeleton />
      ) : failed && isApiError(failed.error) && failed.error.code === 'productNotFound' ? (
        <EmptyState
          icon={<PackageX className="size-7" />}
          title={t('notFoundTitle')}
          message={t('notFoundMessage')}
          action={
            <Link href={`/panel/${business.slug}/productos/`} className={buttonClasses('secondary')}>
              {t('back')}
            </Link>
          }
        />
      ) : failed ? (
        <LoadError error={failed.error} onRetry={() => failed.refetch()} />
      ) : (
        <ProductEditor
          key={productId ?? 'new'}
          product={product.data ?? null}
          categories={categories.data ?? []}
        />
      )}
    </RequirePermission>
  );
}

function ProductEditor({ product, categories }: { product: Product | null; categories: Category[] }) {
  const t = useTranslations('panel.catalog.form');
  const common = useTranslations('panel.common');
  const errorText = useErrorText();
  const validationText = useValidationText();
  const router = useRouter();
  const { business, can } = useActiveBusiness();
  const { create, update, bulkUpdate } = useProductMutations();
  const suggestSku = useSuggestSku();

  const creating = product === null;
  const productsHref = `/panel/${business.slug}/productos/`;
  const canEdit = creating ? can('product.create') : can('product.update');
  const includeCost = can('product.view_cost');
  const firstCategory = categories.find((category) => !category.isArchived)?.id ?? '';
  const [baseline, setBaseline] = useState<ProductDraft>(() =>
    product ? draftFromProduct(product) : emptyDraft(firstCategory),
  );
  const [draft, setDraft] = useState<ProductDraft>(baseline);
  const [submitted, setSubmitted] = useState(false);
  const [takenCode, setTakenCode] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [archiving, setArchiving] = useState(false);

  const dirty = useMemo(() => JSON.stringify(draft) !== JSON.stringify(baseline), [draft, baseline]);
  const errors = useMemo<DraftErrors>(() => {
    const found = submitted ? validateDraft(draft) : {};
    if (takenCode) {
      for (const [field, value] of codeFields(draft)) {
        if (normalizeCode(value) === takenCode) found[field] ??= 'productCodeTaken';
      }
    }
    return found;
  }, [draft, submitted, takenCode]);

  // Leaving with unsaved changes asks the browser's own "leave site?" question.
  useEffect(() => {
    if (!dirty || saving) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener('beforeunload', warn);
    return () => window.removeEventListener('beforeunload', warn);
  }, [dirty, saving]);

  const change = (next: ProductDraft) => {
    setDraft(next);
    if (takenCode) setTakenCode(null);
  };
  const set = <K extends keyof ProductDraft>(key: K, value: ProductDraft[K]) => change({ ...draft, [key]: value });

  const warnRemovedStock = useMemo(() => {
    if (!product) return false;
    if (product.hasVariants) {
      const kept = new Set(draft.hasVariants ? draft.variants.map((variant) => variant.id) : []);
      return product.variants.some((variant) => variant.stock > 0 && !kept.has(variant.id));
    }
    return draft.hasVariants && product.stock > 0;
  }, [product, draft.hasVariants, draft.variants]);

  async function suggest(): Promise<string | null> {
    if (!draft.categoryId) {
      setSubmitted(true);
      return null;
    }
    try {
      return await suggestSku.mutateAsync(draft.categoryId);
    } catch (error) {
      toast.error(errorText(error));
      return null;
    }
  }

  async function generateSkus() {
    const base = draft.sku.trim() || (await suggest());
    if (base) change(fillVariantSkus({ ...draft, sku: base }, base));
  }

  async function save() {
    setSubmitted(true);
    const problems = validateDraft(draft);
    if (Object.keys(problems).length > 0) {
      toast.error(t('fixErrors'));
      return;
    }
    setSaving(true);
    try {
      const input = draftToInput(draft, { includeCost, creating });
      if (creating) {
        const created = await create.mutateAsync({ input, images: draft.images });
        toast.success(t('created'));
        router.replace(`/panel/${business.slug}/productos/${created.id}/`);
      } else {
        const saved = await update.mutateAsync({ id: product.id, input, images: draft.images });
        const next = draftFromProduct(saved);
        setBaseline(next);
        setDraft(next);
        setSubmitted(false);
        toast.success(t('saved'));
      }
    } catch (error) {
      if (isApiError(error) && error.code === 'productCodeTaken' && typeof error.details?.code === 'string') {
        setTakenCode(normalizeCode(error.details.code));
      }
      toast.error(errorText(error));
    } finally {
      setSaving(false);
    }
  }

  function discard() {
    if (creating) {
      router.push(productsHref);
      return;
    }
    setDraft(baseline);
    setSubmitted(false);
    setTakenCode(null);
  }

  const price = parseAmount(draft.salePrice);
  const cost = parseAmount(draft.costPrice);
  const margin = price > 0 && cost >= 0 ? marginOf(price, cost) : null;
  const visibleCategories = categories.filter((category) => !category.isArchived || category.id === draft.categoryId);

  return (
    <div className="flex flex-col gap-5 pb-24">
      <div className="flex flex-wrap items-end justify-between gap-3">
        <div className="flex min-w-0 flex-col gap-1">
          <Link href={productsHref} className="inline-flex items-center gap-1 text-sm font-semibold text-secondary hover:text-primary">
            <ArrowLeft className="size-4" />
            {t('back')}
          </Link>
          <h1 className="truncate text-2xl font-bold tracking-tight sm:text-[28px]">
            {creating ? t('newTitle') : product.name}
          </h1>
        </div>
        {!creating && (
          <div className="flex flex-wrap gap-2">
            {can('stock.movements_view') && (
              <Link
                href={`/panel/${business.slug}/inventario/movimientos/?producto=${product.id}&etiqueta=${encodeURIComponent(product.name)}`}
                className={buttonClasses('secondary', 'sm')}
              >
                <History className="size-4" />
                {t('movements')}
              </Link>
            )}
            <Link href={`${productsHref}etiquetas/?ids=${product.id}`} className={buttonClasses('secondary', 'sm')}>
              <Tag className="size-4" />
              {t('printLabels')}
            </Link>
            {can('product.archive') &&
              (product.isActive ? (
                <Button size="sm" variant="secondary" onClick={() => setArchiving(true)}>
                  <Archive className="size-4" />
                  {t('archive')}
                </Button>
              ) : (
                <Button
                  size="sm"
                  variant="secondary"
                  loading={bulkUpdate.isPending}
                  onClick={async () => {
                    try {
                      await bulkUpdate.mutateAsync({ ids: [product.id], patch: { isActive: true } });
                      toast.success(t('restored'));
                    } catch (error) {
                      toast.error(errorText(error));
                    }
                  }}
                >
                  <ArchiveRestore className="size-4" />
                  {t('restore')}
                </Button>
              ))}
          </div>
        )}
      </div>

      {!creating && !product.isActive && (
        <p role="status" className="rounded-xl bg-warning-surface px-4 py-3 text-[15px] text-warning-text">
          {t('archivedBanner')}
        </p>
      )}
      {!canEdit && <p className="text-sm text-secondary">{common('readOnly')}</p>}

      <form
        noValidate
        onSubmit={(event) => {
          event.preventDefault();
          void save();
        }}
      >
        <fieldset disabled={!canEdit || saving} className="grid min-w-0 gap-5 lg:grid-cols-[minmax(0,1fr)_340px]">
          <div className="flex min-w-0 flex-col gap-5">
            <Card>
              <CardHeader title={t('dataTitle')} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="product-name"
                  label={t('name')}
                  value={draft.name}
                  maxLength={120}
                  error={errors.name}
                  onChange={(event) => set('name', event.target.value)}
                  className="sm:col-span-2"
                />
                <SelectField
                  id="product-category"
                  label={t('category')}
                  value={draft.categoryId}
                  error={errors.categoryId}
                  hint={categories.length === 0 ? t('noCategories') : undefined}
                  onChange={(event) => set('categoryId', event.target.value)}
                  className="sm:col-span-2"
                >
                  <option value="" disabled>
                    {t('chooseCategory')}
                  </option>
                  {visibleCategories.map((category) => (
                    <option key={category.id} value={category.id}>
                      {category.name}
                    </option>
                  ))}
                </SelectField>
                <Field htmlFor="product-description" label={t('description')} hint={t('descriptionHint')} className="sm:col-span-2">
                  <Textarea
                    id="product-description"
                    rows={3}
                    maxLength={2000}
                    value={draft.description}
                    aria-describedby={fieldMessageId('product-description')}
                    onChange={(event) => set('description', event.target.value)}
                  />
                </Field>
              </div>
            </Card>

            <Card>
              <CardHeader title={t('priceTitle')} />
              <div className="grid gap-4 sm:grid-cols-2">
                <TextField
                  id="product-price"
                  label={t('salePrice')}
                  inputMode="decimal"
                  value={draft.salePrice}
                  error={errors.salePrice}
                  hint={t('salePriceHint')}
                  onChange={(event) => set('salePrice', event.target.value)}
                />
                {includeCost && (
                  <TextField
                    id="product-cost"
                    label={t('costPrice')}
                    inputMode="decimal"
                    value={draft.costPrice}
                    error={errors.costPrice}
                    hint={margin !== null ? t('margin', { margin: `${Math.round(margin * 100)} %` }) : t('costHint')}
                    onChange={(event) => set('costPrice', event.target.value)}
                  />
                )}
              </div>
              {includeCost && costAbovePrice(draft) && (
                <p role="status" className="mt-4 rounded-xl bg-warning-surface px-4 py-3 text-sm text-warning-text">
                  {t('costAbovePrice')}
                </p>
              )}
            </Card>

            <Card>
              <CardHeader title={t('codesTitle')} description={draft.hasVariants ? t('codesVariantsHint') : undefined} />
              <div className="grid gap-4 sm:grid-cols-2">
                <Field htmlFor="product-sku" label={t('sku')} hint={t('skuHint')} error={validationText(errors.sku)}>
                  <div className="flex gap-2">
                    <Input
                      id="product-sku"
                      className="uppercase"
                      maxLength={32}
                      value={draft.sku}
                      invalid={Boolean(errors.sku)}
                      aria-describedby={fieldMessageId('product-sku')}
                      onChange={(event) => set('sku', event.target.value)}
                    />
                    <Button
                      variant="secondary"
                      loading={suggestSku.isPending}
                      onClick={async () => {
                        const sku = await suggest();
                        if (sku) set('sku', sku);
                      }}
                    >
                      <Sparkles className="size-4" />
                      {t('suggestSku')}
                    </Button>
                  </div>
                </Field>
                {!draft.hasVariants && (
                  <TextField
                    id="product-barcode"
                    label={t('barcode')}
                    hint={t('barcodeHint')}
                    className="[&_input]:uppercase"
                    maxLength={32}
                    value={draft.barcode}
                    error={errors.barcode}
                    onChange={(event) => set('barcode', event.target.value)}
                  />
                )}
              </div>
            </Card>

            <ProductVariants
              draft={draft}
              onChange={change}
              errors={errors}
              includeCost={includeCost}
              editing={!creating}
              disabled={!canEdit}
              warnRemovedStock={warnRemovedStock}
              onGenerateSkus={generateSkus}
              generatingSkus={suggestSku.isPending}
            />

            {creating ? (
              <InitialStockCard draft={draft} onChange={change} errors={errors} />
            ) : (
              <p className="text-sm text-secondary">
                {t('stockReadOnly')}{' '}
                {can('stock.adjust') && (
                  <Link href={`/panel/${business.slug}/inventario/ajuste/`} className="font-semibold text-primary hover:underline">
                    {t('adjustStock')}
                  </Link>
                )}
              </p>
            )}
          </div>

          <div className="flex min-w-0 flex-col gap-5">
            <ProductPhotos
              images={draft.images}
              disabled={!canEdit}
              onChange={(images) =>
                change({
                  ...draft,
                  images,
                  // A variant cannot point to a photo that is gone.
                  variants: draft.variants.map((variant) =>
                    variant.imageId && !images.some((image) => image.id === variant.imageId)
                      ? { ...variant, imageId: null }
                      : variant,
                  ),
                })
              }
            />
            <Card>
              <Switch
                checked={draft.showOnline}
                onCheckedChange={(checked) => set('showOnline', checked)}
                label={t('showOnline')}
                description={t('showOnlineHint')}
                disabled={!canEdit}
              />
            </Card>
          </div>
        </fieldset>

        {canEdit && (creating || dirty) && (
          <div className="fixed inset-x-0 bottom-0 z-40 border-t border-divider bg-surface/95 backdrop-blur lg:left-64 print:hidden">
            <div className="mx-auto flex max-w-[1280px] justify-end gap-2 px-4 py-3 sm:px-6 lg:px-8">
              <Button
                variant="ghost"
                disabled={saving}
                onClick={discard}
              >
                {creating ? common('cancel') : t('discard')}
              </Button>
              <Button type="submit" loading={saving}>
                {creating ? t('create') : t('save')}
              </Button>
            </div>
          </div>
        )}
      </form>

      {!creating && (
        <div className="lg:max-w-[calc(100%-360px)]">
          <BranchPricesCard product={product} />
        </div>
      )}

      {!creating && (
        <ConfirmDialog
          open={archiving}
          onOpenChange={setArchiving}
          title={t('archiveTitle', { name: product.name })}
          message={t('archiveMessage')}
          confirmLabel={t('archive')}
          cancelLabel={common('cancel')}
          closeLabel={common('close')}
          tone="danger"
          errorText={errorText}
          onConfirm={async () => {
            await bulkUpdate.mutateAsync({ ids: [product.id], patch: { isActive: false } });
            toast.success(t('archived'));
          }}
        />
      )}
    </div>
  );
}

/** Every code field of the draft, to point at the one the backend says is taken. */
function codeFields(draft: ProductDraft): [string, string][] {
  return [
    ['sku', draft.sku],
    ['barcode', draft.hasVariants ? '' : draft.barcode],
    ...(draft.hasVariants
      ? draft.variants.flatMap((variant): [string, string][] => [
          [`variants.${variant.key}.sku`, variant.sku],
          [`variants.${variant.key}.barcode`, variant.barcode],
        ])
      : []),
  ];
}
