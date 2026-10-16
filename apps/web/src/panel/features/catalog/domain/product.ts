import type { Page } from '@cumavi-pos/api-client';

// `/v1/products*` (docs/modulos/productos.md §7). Prices in Bs; `stock` is the
// stock of the branch sent as `x-branch-id`. Cost fields only come with
// `product.view_cost` (PRO-R12).

export interface ProductImage {
  id: string;
  url: string;
}

export interface VariantOption {
  name: string;
  values: string[];
}

export interface ProductVariant {
  id: string;
  /** PRO-R4: values in lowercase joined with `/`, in the order of the options: `rojo/38`. */
  key: string;
  optionValues: Record<string, string>;
  /** Own price, or null to use the product's (PRO-R9). */
  price: number | null;
  costPrice?: number | null;
  stock: number;
  imageId: string | null;
  sku: string | null;
  barcode: string | null;
  isActive: boolean;
}

export type StockLevel = 'ok' | 'low' | 'out';

export interface Product {
  id: string;
  name: string;
  slug: string;
  categoryId: string;
  description: string;
  /** Base price; the effective one per branch can differ (branch prices). */
  salePrice: number;
  costPrice?: number | null;
  hasVariants: boolean;
  isActive: boolean;
  showOnline: boolean;
  /** Product codes; with variants they live on each variant (PRO-R8). */
  sku: string | null;
  barcode: string | null;
  images: ProductImage[];
  options: VariantOption[];
  variants: ProductVariant[];
  stock: number;
  stockLevel: StockLevel;
  createdAt: string;
}

/** Row of the product list. */
export interface ProductSummary {
  id: string;
  name: string;
  categoryId: string;
  salePrice: number;
  costPrice?: number | null;
  hasVariants: boolean;
  variantCount: number;
  isActive: boolean;
  showOnline: boolean;
  sku: string | null;
  barcode: string | null;
  imageUrl: string | null;
  stock: number;
  stockLevel: StockLevel;
}

export interface ProductQuery {
  /** Name, category, variant value, SKU or barcode; 3+ characters, accents ignored. */
  q?: string;
  categoryId?: string;
  stockLevel?: Exclude<StockLevel, 'ok'>;
  showOnline?: boolean;
  includeArchived?: boolean;
  page: number;
  limit: number;
}

/** Body of `POST /v1/products` and `PUT /v1/products/{id}` (images go through their own endpoints). */
export interface ProductInput {
  name: string;
  categoryId: string;
  description: string;
  salePrice: number;
  costPrice?: number;
  showOnline: boolean;
  sku: string | null;
  barcode: string | null;
  options: VariantOption[];
  variants: {
    id?: string;
    key: string;
    optionValues: Record<string, string>;
    price: number | null;
    costPrice?: number | null;
    imageId: string | null;
    sku: string | null;
    barcode: string | null;
    isActive: boolean;
  }[];
  /** Only on create (PRO-R10): `initial` stock movements per branch and variant key. */
  initialStock?: { branchId: string; variantKey: string; quantity: number }[];
}

/** An image of the form: one already saved (id from the API) or a new file. */
export interface DraftImage {
  id: string;
  url: string;
  file?: File;
}

export interface BranchPrice {
  branchId: string;
  /** Null: the price of the product (simple product or every variant without its own). */
  variantId: string | null;
  price: number;
}

export interface BulkProductPatch {
  categoryId?: string;
  showOnline?: boolean;
  isActive?: boolean;
}

export interface ProductsRepository {
  list(query: ProductQuery): Promise<Page<ProductSummary>>;
  get(id: string): Promise<Product>;
  /** Creates the product, uploads its new images and links variant photos. */
  create(input: ProductInput, images: DraftImage[]): Promise<Product>;
  /** Saves the product and its images (new, removed, order) together. */
  update(id: string, input: ProductInput, images: DraftImage[]): Promise<Product>;
  /** Category, online visibility or archive for several products (PATCH each until BN7). */
  bulkUpdate(ids: string[], patch: BulkProductPatch): Promise<void>;
  suggestSku(categoryId: string): Promise<string>;
  branchPrices(productId: string): Promise<BranchPrice[]>;
  /** `PUT /v1/branches/{id}/prices`; a null price removes the branch price. */
  setBranchPrices(
    branchId: string,
    entries: { productId: string; variantId: string | null; price: number | null }[],
  ): Promise<void>;
}

export const MAX_PRODUCT_IMAGES = 10;

/** PRO-R4: `{Color: 'Rojo', Talla: '38'}` with options Color, Talla → `rojo/38`. */
export function variantKey(options: readonly VariantOption[], optionValues: Record<string, string>): string {
  return options.map((option) => (optionValues[option.name] ?? '').trim().toLowerCase()).join('/');
}

/** `Rojo · 38`, in the order of the options. */
export function variantLabel(options: readonly VariantOption[], optionValues: Record<string, string>): string {
  return options.map((option) => optionValues[option.name]).filter(Boolean).join(' · ');
}

/** Every combination of the option values (PRO-R3), in the order the app builds them. */
export function combinations(options: readonly VariantOption[]): Record<string, string>[] {
  return options.reduce<Record<string, string>[]>(
    (result, option) =>
      option.values.length === 0
        ? result
        : result.flatMap((partial) => option.values.map((value) => ({ ...partial, [option.name]: value }))),
    options.some((option) => option.values.length > 0) ? [{}] : [],
  );
}

/** Stock level with the business's threshold (business_settings.low_stock_threshold). */
export function stockLevelOf(quantity: number, lowStockThreshold: number): StockLevel {
  if (quantity <= 0) return 'out';
  return quantity <= lowStockThreshold ? 'low' : 'ok';
}

/** Gross margin over the price, 0–1; null without a price. */
export function marginOf(price: number, cost: number): number | null {
  return price > 0 ? (price - cost) / price : null;
}
