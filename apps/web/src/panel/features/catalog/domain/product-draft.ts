import { isValidBarcode, isValidSku, normalizeCode, normalizeText, variantSku } from './codes';
import {
  combinations,
  type DraftImage,
  type Product,
  type ProductInput,
  type VariantOption,
  variantKey,
} from './product';

// Model of the product form. Numbers stay as typed text until saving, so the
// form never fights the person typing "12," on the way to "12,50".

export interface DraftVariant {
  /** Server id; null for a combination that does not exist yet. */
  id: string | null;
  key: string;
  optionValues: Record<string, string>;
  /** Own price; empty = the product's price. */
  price: string;
  costPrice: string;
  sku: string;
  barcode: string;
  imageId: string | null;
  isActive: boolean;
  /** Stock in the active branch (read only: stock changes through inventory). */
  stock: number;
}

export interface ProductDraft {
  name: string;
  categoryId: string;
  description: string;
  salePrice: string;
  costPrice: string;
  showOnline: boolean;
  sku: string;
  barcode: string;
  hasVariants: boolean;
  options: VariantOption[];
  variants: DraftVariant[];
  images: DraftImage[];
  /** Only when creating: branch id → variant key (`default` without variants) → quantity. */
  initialStock: Record<string, Record<string, string>>;
}

/** Key of the hidden default variant of a simple product (D11). */
export const DEFAULT_VARIANT_KEY = 'default';

export function emptyDraft(categoryId = ''): ProductDraft {
  return {
    name: '',
    categoryId,
    description: '',
    salePrice: '',
    costPrice: '',
    showOnline: true,
    sku: '',
    barcode: '',
    hasVariants: false,
    options: [],
    variants: [],
    images: [],
    initialStock: {},
  };
}

const text = (value: number | null | undefined) => (value === null || value === undefined ? '' : String(value));

export function draftFromProduct(product: Product): ProductDraft {
  return {
    name: product.name,
    categoryId: product.categoryId,
    description: product.description,
    salePrice: text(product.salePrice),
    costPrice: text(product.costPrice),
    showOnline: product.showOnline,
    sku: product.sku ?? '',
    barcode: product.barcode ?? '',
    hasVariants: product.hasVariants,
    options: product.options.map((option) => ({ name: option.name, values: [...option.values] })),
    variants: product.variants.map((variant) => ({
      id: variant.id,
      key: variant.key,
      optionValues: { ...variant.optionValues },
      price: text(variant.price),
      costPrice: text(variant.costPrice),
      sku: variant.sku ?? '',
      barcode: variant.barcode ?? '',
      imageId: variant.imageId,
      isActive: variant.isActive,
      stock: variant.stock,
    })),
    images: product.images.map((image) => ({ id: image.id, url: image.url })),
    initialStock: {},
  };
}

function newVariant(options: readonly VariantOption[], optionValues: Record<string, string>): DraftVariant {
  return {
    id: null,
    key: variantKey(options, optionValues),
    optionValues,
    price: '',
    costPrice: '',
    sku: '',
    barcode: '',
    imageId: null,
    isActive: true,
    stock: 0,
  };
}

/**
 * New options: every combination becomes a variant (PRO-R3). Combinations that
 * already existed keep their id, price, codes and photo (matched by key).
 */
export function withOptions(draft: ProductDraft, options: VariantOption[]): ProductDraft {
  const existing = new Map(draft.variants.map((variant) => [variant.key, variant]));
  const variants = combinations(options).map((optionValues) => {
    const key = variantKey(options, optionValues);
    const previous = existing.get(key);
    return previous ? { ...previous, key, optionValues } : newVariant(options, optionValues);
  });
  return { ...draft, options, variants };
}

/**
 * PRO-R4: renaming a value changes the label, not the variant. The variants
 * that had the old value keep their id and data under the new key.
 */
export function renameOptionValue(
  draft: ProductDraft,
  optionIndex: number,
  oldValue: string,
  newValue: string,
): ProductDraft {
  const option = draft.options[optionIndex];
  if (!option || !newValue.trim() || oldValue === newValue) return draft;
  const options = draft.options.map((candidate, index) =>
    index === optionIndex
      ? { ...candidate, values: candidate.values.map((value) => (value === oldValue ? newValue.trim() : value)) }
      : candidate,
  );
  const variants = draft.variants.map((variant) => {
    if (variant.optionValues[option.name] !== oldValue) return variant;
    const optionValues = { ...variant.optionValues, [option.name]: newValue.trim() };
    return { ...variant, optionValues, key: variantKey(options, optionValues) };
  });
  return { ...draft, options, variants };
}

/** Renaming an option ("Color" → "Colores") keeps every variant. */
export function renameOption(draft: ProductDraft, optionIndex: number, newName: string): ProductDraft {
  const oldName = draft.options[optionIndex]?.name;
  if (oldName === undefined) return draft;
  const options = draft.options.map((option, index) => (index === optionIndex ? { ...option, name: newName } : option));
  const variants = draft.variants.map((variant) => {
    const optionValues = Object.fromEntries(
      Object.entries(variant.optionValues).map(([name, value]) => [name === oldName ? newName : name, value]),
    );
    return { ...variant, optionValues };
  });
  return { ...draft, options, variants };
}

export function setHasVariants(draft: ProductDraft, hasVariants: boolean): ProductDraft {
  if (hasVariants === draft.hasVariants) return draft;
  return hasVariants
    ? { ...draft, hasVariants, options: [{ name: '', values: [] }], variants: [], initialStock: {} }
    : { ...draft, hasVariants, options: [], variants: [], initialStock: {} };
}

/** Fills the empty variant SKUs from the product's: `CAL-004-ROJ-38`. */
export function fillVariantSkus(draft: ProductDraft, productSku: string): ProductDraft {
  const base = normalizeCode(productSku);
  if (!base) return draft;
  return {
    ...draft,
    variants: draft.variants.map((variant) =>
      variant.sku.trim() ? variant : { ...variant, sku: variantSku(base, variant.optionValues) },
    ),
  };
}

export function updateVariant(draft: ProductDraft, key: string, changes: Partial<DraftVariant>): ProductDraft {
  return {
    ...draft,
    variants: draft.variants.map((variant) => (variant.key === key ? { ...variant, ...changes } : variant)),
  };
}

/** Parses "12,5" or "12.50"; NaN for anything that is not a number. */
export function parseAmount(value: string): number {
  const cleaned = value.trim().replace(/\s/g, '').replace(',', '.');
  return cleaned === '' ? Number.NaN : Number(cleaned);
}

export type DraftErrors = Record<string, string>;

/**
 * Validation codes per field (same names as the backend, PRO-R1 to PRO-R8):
 * `name`, `categoryId`, `salePrice`, `costPrice`, `sku`, `barcode`, `options`,
 * `variants.<key>.<field>` and `initialStock`.
 */
export function validateDraft(draft: ProductDraft): DraftErrors {
  const errors: DraftErrors = {};
  if (draft.name.trim().length < 3) errors.name = 'productNameTooShort';
  if (!draft.categoryId) errors.categoryId = 'categoryRequired';
  if (!(parseAmount(draft.salePrice) > 0)) errors.salePrice = 'invalidSalePrice';
  if (draft.costPrice.trim() && !(parseAmount(draft.costPrice) >= 0)) errors.costPrice = 'negativeCostPrice';
  if (!isValidSku(draft.sku)) errors.sku = 'invalidSku';
  if (!isValidBarcode(draft.barcode)) errors.barcode = 'invalidBarcode';

  if (draft.hasVariants) {
    const names = draft.options.map((option) => normalizeText(option.name));
    const incomplete =
      draft.options.length === 0 ||
      names.some((name) => !name) ||
      new Set(names).size !== names.length ||
      draft.options.some(
        (option) =>
          option.values.length === 0 || new Set(option.values.map(normalizeText)).size !== option.values.length,
      ) ||
      !draft.variants.some((variant) => variant.isActive);
    if (incomplete) errors.options = 'incompleteVariantOptions';

    for (const variant of draft.variants) {
      if (variant.price.trim() && !(parseAmount(variant.price) > 0)) {
        errors[`variants.${variant.key}.price`] = 'invalidSalePrice';
      }
      if (variant.costPrice.trim() && !(parseAmount(variant.costPrice) >= 0)) {
        errors[`variants.${variant.key}.costPrice`] = 'negativeCostPrice';
      }
      if (!isValidSku(variant.sku)) errors[`variants.${variant.key}.sku`] = 'invalidSku';
      if (!isValidBarcode(variant.barcode)) errors[`variants.${variant.key}.barcode`] = 'invalidBarcode';
    }
  }

  // PRO-R7: SKUs and barcodes share one namespace; no repeats inside the product.
  const seen = new Map<string, string>();
  const codeFields: [string, string][] = [
    ['sku', draft.sku],
    ['barcode', draft.barcode],
    ...(draft.hasVariants
      ? draft.variants.flatMap((variant): [string, string][] => [
          [`variants.${variant.key}.sku`, variant.sku],
          [`variants.${variant.key}.barcode`, variant.barcode],
        ])
      : []),
  ];
  for (const [field, raw] of codeFields) {
    const code = normalizeCode(raw);
    if (!code || errors[field]) continue;
    const first = seen.get(code);
    if (first) errors[field] = 'productCodeRepeated';
    else seen.set(code, field);
  }

  for (const quantities of Object.values(draft.initialStock)) {
    for (const quantity of Object.values(quantities)) {
      if (quantity.trim() && !/^\d+$/.test(quantity.trim())) errors.initialStock = 'invalidQuantity';
    }
  }
  return errors;
}

/** Cost above the price: allowed, but worth a warning (the app's `costAbovePrice`). */
export function costAbovePrice(draft: ProductDraft): boolean {
  const price = parseAmount(draft.salePrice);
  const cost = parseAmount(draft.costPrice);
  return price > 0 && cost > price;
}

const amountOrNull = (value: string) => (value.trim() ? parseAmount(value) : null);
const codeOrNull = (value: string) => normalizeCode(value) || null;

/**
 * Draft → API body. Cost only goes when the person may see it (PRO-R12), and
 * initial stock only when creating (PRO-R10).
 */
export function draftToInput(
  draft: ProductDraft,
  { includeCost, creating }: { includeCost: boolean; creating: boolean },
): ProductInput {
  const options = draft.hasVariants
    ? draft.options.map((option) => ({ name: option.name.trim(), values: option.values.map((value) => value.trim()) }))
    : [];
  const input: ProductInput = {
    name: draft.name.trim(),
    categoryId: draft.categoryId,
    description: draft.description.trim(),
    salePrice: parseAmount(draft.salePrice),
    showOnline: draft.showOnline,
    sku: codeOrNull(draft.sku),
    barcode: draft.hasVariants ? null : codeOrNull(draft.barcode),
    options,
    variants: draft.hasVariants
      ? draft.variants.map((variant) => ({
          ...(variant.id ? { id: variant.id } : {}),
          key: variantKey(options, variant.optionValues),
          optionValues: variant.optionValues,
          price: amountOrNull(variant.price),
          ...(includeCost ? { costPrice: amountOrNull(variant.costPrice) } : {}),
          imageId: variant.imageId,
          sku: codeOrNull(variant.sku),
          barcode: codeOrNull(variant.barcode),
          isActive: variant.isActive,
        }))
      : [],
  };
  if (includeCost && draft.costPrice.trim()) input.costPrice = parseAmount(draft.costPrice);
  if (creating) {
    input.initialStock = Object.entries(draft.initialStock).flatMap(([branchId, quantities]) =>
      Object.entries(quantities)
        .map(([key, quantity]) => ({ branchId, variantKey: key, quantity: Number(quantity.trim() || 0) }))
        .filter((entry) => entry.quantity > 0),
    );
  }
  return input;
}

/** Keys the initial stock form shows: each variant, or the default one. */
export function stockKeys(draft: ProductDraft): { key: string; label: string }[] {
  return draft.hasVariants
    ? draft.variants
        .filter((variant) => variant.isActive)
        .map((variant) => ({
          key: variant.key,
          label: draft.options.map((option) => variant.optionValues[option.name]).join(' · '),
        }))
    : [{ key: DEFAULT_VARIANT_KEY, label: '' }];
}

export type { DraftImage };
