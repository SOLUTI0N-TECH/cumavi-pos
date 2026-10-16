'use client';

import { Button, Card, CardHeader, cn, Input, Select, Switch } from '@cumavi-pos/ui';
import { Plus, Trash2, Wand2, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { type KeyboardEvent, useState } from 'react';

import { useValidationText } from '@/panel/shared/use-validation-text';
import { normalizeText } from '../domain/codes';
import { variantLabel } from '../domain/product';
import {
  type DraftErrors,
  type ProductDraft,
  renameOption,
  renameOptionValue,
  setHasVariants,
  updateVariant,
  withOptions,
} from '../domain/product-draft';
import { NameDialog } from './name-dialog';

const MAX_OPTIONS = 3;

/** Options (Color, Talla…) and the table of their combinations (PRO-R3, PRO-R4, PRO-R8). */
export function ProductVariants({
  draft,
  onChange,
  errors,
  includeCost,
  editing,
  disabled,
  warnRemovedStock,
  onGenerateSkus,
  generatingSkus,
}: {
  draft: ProductDraft;
  onChange: (draft: ProductDraft) => void;
  errors: DraftErrors;
  includeCost: boolean;
  /** Editing a saved product: shows the stock of each variant. */
  editing: boolean;
  disabled: boolean;
  /** The change removes variants (or the default one) that have stock (PRO-R5, PRO-R6). */
  warnRemovedStock: boolean;
  onGenerateSkus: () => void;
  generatingSkus: boolean;
}) {
  const t = useTranslations('panel.catalog.form');
  const validationText = useValidationText();
  const [renaming, setRenaming] = useState<{ option: number; value: string } | null>(null);

  const setValues = (index: number, values: string[]) =>
    onChange(
      withOptions(
        draft,
        draft.options.map((option, current) => (current === index ? { ...option, values } : option)),
      ),
    );

  return (
    <Card>
      <CardHeader title={t('variantsTitle')} />
      <Switch
        checked={draft.hasVariants}
        onCheckedChange={(checked) => onChange(setHasVariants(draft, checked))}
        label={t('hasVariants')}
        description={t('hasVariantsHint')}
        disabled={disabled}
      />
      {warnRemovedStock && (
        <p role="status" className="mt-4 rounded-xl bg-warning-surface px-4 py-3 text-sm text-warning-text">
          {t('removedWithStock')}
        </p>
      )}
      {draft.hasVariants && (
        <div className="mt-5 flex flex-col gap-4">
          {draft.options.map((option, index) => (
            <div key={index} className="flex flex-col gap-3 rounded-xl border border-divider p-4">
              <div className="flex items-end gap-2">
                <label className="flex flex-1 flex-col gap-1.5">
                  <span className="text-sm font-semibold">{t('optionName')}</span>
                  <Input
                    value={option.name}
                    maxLength={30}
                    placeholder={t('optionNamePlaceholder')}
                    invalid={Boolean(errors.options) && !option.name.trim()}
                    onChange={(event) => onChange(renameOption(draft, index, event.target.value))}
                  />
                </label>
                {draft.options.length > 1 && (
                  <Button
                    variant="ghost"
                    aria-label={t('removeOption', { name: option.name || '—' })}
                    title={t('removeOption', { name: option.name || '—' })}
                    onClick={() => onChange(withOptions(draft, draft.options.filter((_, current) => current !== index)))}
                    className="size-11 px-0"
                  >
                    <Trash2 className="size-4" />
                  </Button>
                )}
              </div>
              <ValuesEditor
                label={t('optionValues', { name: option.name || '—' })}
                values={option.values}
                onAdd={(added) => setValues(index, [...option.values, ...added])}
                onRemove={(value) => setValues(index, option.values.filter((other) => other !== value))}
                onRename={(value) => setRenaming({ option: index, value })}
              />
            </div>
          ))}
          {errors.options && (
            <p className="text-[13px] text-error-text" role="alert">
              {validationText(errors.options)}
            </p>
          )}
          {draft.options.length < MAX_OPTIONS && (
            <Button
              size="sm"
              variant="secondary"
              className="self-start"
              onClick={() => onChange({ ...draft, options: [...draft.options, { name: '', values: [] }] })}
            >
              <Plus className="size-4" />
              {t('addOption')}
            </Button>
          )}

          {draft.variants.length > 0 && (
            <>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-2">
                <h3 className="font-bold">{t('variantsSummary', { count: draft.variants.length })}</h3>
                <Button size="sm" variant="secondary" loading={generatingSkus} onClick={onGenerateSkus}>
                  <Wand2 className="size-4" />
                  {t('generateSkus')}
                </Button>
              </div>
              <VariantsTable draft={draft} onChange={onChange} errors={errors} includeCost={includeCost} editing={editing} />
            </>
          )}
        </div>
      )}
      {renaming && (
        <NameDialog
          title={t('renameValue', { value: renaming.value })}
          label={t('optionValues', { name: draft.options[renaming.option]?.name ?? '' })}
          initial={renaming.value}
          maxLength={30}
          validate={(name) => {
            const values = draft.options[renaming.option]?.values ?? [];
            const taken = values.some(
              (value) => value !== renaming.value && normalizeText(value) === normalizeText(name),
            );
            return !name.trim() || taken ? 'incompleteVariantOptions' : null;
          }}
          onSubmit={(name) => onChange(renameOptionValue(draft, renaming.option, renaming.value, name))}
          onClose={() => setRenaming(null)}
        />
      )}
    </Card>
  );
}

/** Chips of the values with a field that adds on Enter or comma. */
function ValuesEditor({
  label,
  values,
  onAdd,
  onRemove,
  onRename,
}: {
  label: string;
  values: string[];
  onAdd: (values: string[]) => void;
  onRemove: (value: string) => void;
  onRename: (value: string) => void;
}) {
  const t = useTranslations('panel.catalog.form');
  const [text, setText] = useState('');

  function commit() {
    const existing = new Set(values.map(normalizeText));
    const added: string[] = [];
    for (const raw of text.split(',')) {
      const value = raw.trim().slice(0, 30);
      if (!value || existing.has(normalizeText(value))) continue;
      existing.add(normalizeText(value));
      added.push(value);
    }
    if (added.length) onAdd(added);
    setText('');
  }

  function onKeyDown(event: KeyboardEvent<HTMLInputElement>) {
    if (event.key === 'Enter' || event.key === ',') {
      event.preventDefault();
      commit();
    } else if (event.key === 'Backspace' && !text && values.length) {
      onRemove(values[values.length - 1]!);
    }
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="text-sm font-semibold">{label}</span>
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-border-soft p-2 focus-within:border-ink">
        {values.map((value) => (
          <span
            key={value}
            className="inline-flex h-8 items-center gap-0.5 rounded-full border border-border-soft bg-background pr-1 pl-3 text-sm font-semibold"
          >
            <button type="button" onClick={() => onRename(value)} title={t('renameValue', { value })}>
              {value}
            </button>
            <button
              type="button"
              aria-label={t('removeValue', { value })}
              onClick={() => onRemove(value)}
              className="flex size-6 items-center justify-center rounded-full text-secondary hover:bg-surface-muted hover:text-primary"
            >
              <X className="size-3.5" />
            </button>
          </span>
        ))}
        <input
          value={text}
          onChange={(event) => setText(event.target.value)}
          onKeyDown={onKeyDown}
          onBlur={commit}
          aria-label={label}
          placeholder={t('valuePlaceholder')}
          className="h-8 min-w-40 flex-1 bg-transparent px-1 text-[15px] outline-none disabled:cursor-not-allowed"
        />
      </div>
    </div>
  );
}

function VariantsTable({
  draft,
  onChange,
  errors,
  includeCost,
  editing,
}: {
  draft: ProductDraft;
  onChange: (draft: ProductDraft) => void;
  errors: DraftErrors;
  includeCost: boolean;
  editing: boolean;
}) {
  const t = useTranslations('panel.catalog.form');
  const validationText = useValidationText();
  const cell = 'h-9 px-3 text-sm';
  const errorOf = (key: string, field: string) => errors[`variants.${key}.${field}`];

  return (
    <div className="overflow-x-auto rounded-xl border border-divider">
      <table className="w-full min-w-[720px] border-collapse text-left text-sm">
        <thead className="border-b border-divider bg-surface-muted text-xs font-semibold tracking-wide text-secondary uppercase">
          <tr>
            <th className="px-3 py-2">{t('variantColumns.variant')}</th>
            <th className="px-3 py-2">{t('variantColumns.price')}</th>
            {includeCost && <th className="px-3 py-2">{t('variantColumns.cost')}</th>}
            <th className="px-3 py-2">{t('variantColumns.sku')}</th>
            <th className="px-3 py-2">{t('variantColumns.barcode')}</th>
            <th className="px-3 py-2">{t('variantColumns.photo')}</th>
            {editing && <th className="px-3 py-2 text-right">{t('variantColumns.stock')}</th>}
            <th className="px-3 py-2 text-center">{t('variantColumns.active')}</th>
          </tr>
        </thead>
        <tbody className="divide-y divide-divider-soft">
          {draft.variants.map((variant) => {
            const label = variantLabel(draft.options, variant.optionValues);
            const fieldErrors = ['price', 'costPrice', 'sku', 'barcode']
              .map((field) => errorOf(variant.key, field))
              .filter(Boolean);
            return (
              <tr key={variant.key} className={cn(!variant.isActive && 'bg-surface-muted/60 text-secondary')}>
                <td className="min-w-40 px-3 py-2 align-top">
                  <span className="block pt-2 font-semibold whitespace-nowrap">{label}</span>
                  {fieldErrors.length > 0 && (
                    <span className="block text-[12px] leading-snug text-error-text">{validationText(fieldErrors[0])}</span>
                  )}
                </td>
                <td className="px-3 py-2 align-top">
                  <Input
                    className={cn(cell, 'w-28')}
                    inputMode="decimal"
                    aria-label={`${t('variantColumns.price')} ${label}`}
                    placeholder={draft.salePrice || '0'}
                    value={variant.price}
                    invalid={Boolean(errorOf(variant.key, 'price'))}
                    onChange={(event) => onChange(updateVariant(draft, variant.key, { price: event.target.value }))}
                  />
                </td>
                {includeCost && (
                  <td className="px-3 py-2 align-top">
                    <Input
                      className={cn(cell, 'w-28')}
                      inputMode="decimal"
                      aria-label={`${t('variantColumns.cost')} ${label}`}
                      placeholder={draft.costPrice || '0'}
                      value={variant.costPrice}
                      invalid={Boolean(errorOf(variant.key, 'costPrice'))}
                      onChange={(event) =>
                        onChange(updateVariant(draft, variant.key, { costPrice: event.target.value }))
                      }
                    />
                  </td>
                )}
                <td className="px-3 py-2 align-top">
                  <Input
                    className={cn(cell, 'w-40 uppercase')}
                    aria-label={`${t('variantColumns.sku')} ${label}`}
                    value={variant.sku}
                    maxLength={32}
                    invalid={Boolean(errorOf(variant.key, 'sku'))}
                    onChange={(event) => onChange(updateVariant(draft, variant.key, { sku: event.target.value }))}
                  />
                </td>
                <td className="px-3 py-2 align-top">
                  <Input
                    className={cn(cell, 'w-40 uppercase')}
                    aria-label={`${t('variantColumns.barcode')} ${label}`}
                    value={variant.barcode}
                    maxLength={32}
                    invalid={Boolean(errorOf(variant.key, 'barcode'))}
                    onChange={(event) =>
                      onChange(updateVariant(draft, variant.key, { barcode: event.target.value }))
                    }
                  />
                </td>
                <td className="px-3 py-2 align-top">
                  <Select
                    className="w-32 [&_select]:h-9 [&_select]:text-sm"
                    aria-label={t('photoOf', { variant: label })}
                    value={variant.imageId ?? ''}
                    onChange={(event) =>
                      onChange(updateVariant(draft, variant.key, { imageId: event.target.value || null }))
                    }
                  >
                    <option value="">{t('noPhoto')}</option>
                    {draft.images.map((image, index) => (
                      <option key={image.id} value={image.id}>
                        {t('photoNumber', { number: index + 1 })}
                      </option>
                    ))}
                  </Select>
                </td>
                {editing && <td className="px-3 py-2 pt-4 text-right align-top tabular-nums">{variant.id ? variant.stock : '—'}</td>}
                <td className="px-3 py-2 pt-4 text-center align-top">
                  <input
                    type="checkbox"
                    className="size-4 accent-ink"
                    aria-label={`${t('variantColumns.active')} ${label}`}
                    checked={variant.isActive}
                    onChange={(event) =>
                      onChange(updateVariant(draft, variant.key, { isActive: event.target.checked }))
                    }
                  />
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
    </div>
  );
}
