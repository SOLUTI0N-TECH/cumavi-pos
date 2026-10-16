import rawCatalog from '@cumavi-pos/mock-catalog/catalog.json';

import type { Category } from '../domain/category';
import { variantSku } from '../domain/codes';
import type { BranchPrice, Product, ProductVariant, VariantOption } from '../domain/product';
import { DEFAULT_VARIANT_KEY } from '../domain/product-draft';

// Demo catalog of the panel: the products of packages/mock-catalog (what the
// store shows) with the costs, SKUs and EAN-13 codes of the app's seed
// (apps/mobile/.../catalog_seed_data.dart), so the three demos match.

interface RawProduct {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  price: number;
  description: string;
  images: { id: string; file: string }[];
  createdDaysAgo: number;
  options?: VariantOption[];
  variants?: { id: string; optionValues: Record<string, string>; stock: number; imageId?: string }[];
  stock?: number;
}

const COSTS: Record<string, number> = {
  'p-001': 290,
  'p-002': 420,
  'p-003': 45,
  'p-004': 95,
  'p-005': 230,
  'p-006': 55,
  'p-007': 150,
  'p-008': 28,
  'p-009': 190,
  'p-010': 240,
  'p-011': 38,
  'p-012': 265,
  'p-013': 160,
  'p-014': 48,
};

const SKU_PREFIXES: Record<string, string> = { clothing: 'ROP', footwear: 'CAL', accessories: 'ACC' };

/** EAN-13 with Bolivia's GS1 prefix 777, like the app's seed. */
function barcodeFor(productId: string, variantIndex = 0): string {
  const body = `7770000${productId.slice(2)}${String(variantIndex).padStart(2, '0')}`;
  let sum = 0;
  for (let index = 0; index < body.length; index += 1) sum += Number(body[index]) * (index % 2 === 0 ? 1 : 3);
  return `${body}${(10 - (sum % 10)) % 10}`;
}

/** Product as the mock keeps it: stock per branch and variant key, branch prices. */
export interface StoredProduct extends Omit<Product, 'stock' | 'stockLevel' | 'variants'> {
  variants: Omit<ProductVariant, 'stock'>[];
  /** branch id → variant key (`default` for a simple product) → quantity. */
  stockByBranch: Record<string, Record<string, number>>;
  branchPrices: BranchPrice[];
}

export interface CatalogState {
  categories: Category[];
  products: StoredProduct[];
}

const C1 = 'branch-c1';
const C2 = 'branch-c2';

/** Miraflores (C2) carries a smaller assortment than Sopocachi (C1). */
const secondBranchStock = (stock: number) => Math.floor(stock / 2);

function demoProduct(raw: RawProduct): StoredProduct {
  const productSku = `${SKU_PREFIXES[raw.categoryId] ?? 'PRD'}-${raw.id.slice(2)}`;
  const createdAt = new Date(Date.now() - raw.createdDaysAgo * 86_400_000).toISOString();
  const images = raw.images.map((image) => ({ id: image.id, url: `/mock-catalog/${image.file}` }));
  const options = raw.options ?? [];
  const rawVariants = raw.variants ?? [];

  const variants = rawVariants.map((variant, index) => ({
    id: `${raw.id}-${variant.id}`,
    key: variant.id,
    optionValues: variant.optionValues,
    price: null,
    costPrice: null,
    imageId: variant.imageId ?? null,
    sku: variantSku(productSku, variant.optionValues),
    barcode: barcodeFor(raw.id, index + 1),
    isActive: true,
  }));

  const stockC1 =
    rawVariants.length > 0
      ? Object.fromEntries(rawVariants.map((variant) => [variant.id, variant.stock]))
      : { [DEFAULT_VARIANT_KEY]: raw.stock ?? 0 };
  const stockC2 = Object.fromEntries(Object.entries(stockC1).map(([key, stock]) => [key, secondBranchStock(stock)]));

  return {
    id: raw.id,
    name: raw.name,
    slug: raw.slug,
    categoryId: raw.categoryId,
    description: raw.description,
    salePrice: raw.price,
    costPrice: COSTS[raw.id] ?? null,
    hasVariants: variants.length > 0,
    isActive: true,
    showOnline: true,
    sku: productSku,
    barcode: variants.length > 0 ? null : barcodeFor(raw.id),
    images,
    options,
    variants,
    createdAt,
    stockByBranch: { [C1]: stockC1, [C2]: stockC2 },
    // One branch price to show the feature: running shoes cost more in Miraflores.
    branchPrices: raw.id === 'p-012' ? [{ branchId: C2, variantId: null, price: 450 }] : [],
  };
}

export function demoCatalog(): CatalogState {
  const store = rawCatalog.stores[0]!;
  return {
    categories: store.categories.map((category, index) => ({
      id: category.id,
      name: category.name,
      sortOrder: index + 1,
      isArchived: false,
      productCount: 0,
    })),
    products: (store.products as RawProduct[]).map(demoProduct),
  };
}
