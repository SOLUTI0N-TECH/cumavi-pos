import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type { CategoriesRepository, Category } from '../domain/category';
import type {
  BranchPrice,
  BulkProductPatch,
  DraftImage,
  Product,
  ProductInput,
  ProductQuery,
  ProductsRepository,
  ProductSummary,
  StockLevel,
  VariantOption,
} from '../domain/product';

/** `/v1/categories` (B2). */
export class HttpCategoriesRepository implements CategoriesRepository {
  constructor(private readonly api: ApiClient) {}

  list(includeArchived: boolean): Promise<Category[]> {
    return this.api.get<Category[]>('/categories', { query: { includeArchived } });
  }

  create(name: string): Promise<Category> {
    return this.api.post<Category>('/categories', { name });
  }

  rename(id: string, name: string): Promise<Category> {
    return this.api.patch<Category>(`/categories/${encodeURIComponent(id)}`, { name });
  }

  setArchived(id: string, isArchived: boolean): Promise<Category> {
    return this.api.patch<Category>(`/categories/${encodeURIComponent(id)}`, { isArchived });
  }

  async reorder(ids: string[]): Promise<void> {
    await this.api.put('/categories/order', { ids });
  }
}

// ---------- the backend's shapes ----------

type ApiStockLevel = 'healthy' | 'low' | 'outOfStock';

interface ApiProductImage {
  id: string;
  fileId: string;
  url: string;
  thumbUrl: string | null;
}

interface ApiVariant {
  id: string;
  key: string;
  optionValues: Record<string, string>;
  /** Price in the active branch. */
  price: number;
  /** The variant's own price; null = the product's. */
  variantPrice: number | null;
  costPrice?: number;
  stock: number;
  imageId: string | null;
  sku: string | null;
  barcode: string | null;
  isActive: boolean;
}

/** `GET /products` items and `GET /products/:id` share this shape. */
export interface ApiProduct {
  id: string;
  name: string;
  slug: string;
  description: string;
  categoryId: string;
  /** Price in the active branch. */
  salePrice: number;
  /** The product's own price, without branch prices. */
  basePrice: number;
  costPrice?: number;
  hasVariants: boolean;
  isActive: boolean;
  showOnline: boolean;
  sku: string | null;
  barcode: string | null;
  images: ApiProductImage[];
  options: VariantOption[];
  variants: ApiVariant[];
  stock: number;
  stockLevel: ApiStockLevel;
  createdAt: string;
}

const LEVEL_FROM_API: Record<ApiStockLevel, StockLevel> = { healthy: 'ok', low: 'low', outOfStock: 'out' };

/**
 * `stockLevel` for `GET /products`. Asking only `outOfStock` fails on the
 * backend (500: an untyped SQL parameter), so "out" asks for low and out
 * together and the caller keeps the out ones.
 */
export const stockLevelQuery = (level: Exclude<StockLevel, 'ok'> | undefined): string | undefined =>
  level === 'out' ? 'low,outOfStock' : level;

export function stockLevelFromApi(level: ApiStockLevel): StockLevel {
  return LEVEL_FROM_API[level] ?? 'ok';
}

/** A row of the product list: the price and stock of the active branch. */
export function productSummaryFromApi(product: ApiProduct): ProductSummary {
  const cover = product.images[0];
  return {
    id: product.id,
    name: product.name,
    categoryId: product.categoryId,
    salePrice: product.salePrice,
    ...(product.costPrice !== undefined && { costPrice: product.costPrice }),
    hasVariants: product.hasVariants,
    variantCount: product.variants.length,
    isActive: product.isActive,
    showOnline: product.showOnline,
    sku: product.sku,
    barcode: product.barcode,
    imageUrl: cover ? (cover.thumbUrl ?? cover.url) : null,
    stock: product.stock,
    stockLevel: stockLevelFromApi(product.stockLevel),
  };
}

/** The product as the editor sees it: its own prices, not the branch's. */
export function productFromApi(product: ApiProduct): Product {
  return {
    id: product.id,
    name: product.name,
    slug: product.slug,
    categoryId: product.categoryId,
    description: product.description,
    salePrice: product.basePrice,
    ...(product.costPrice !== undefined && { costPrice: product.costPrice }),
    hasVariants: product.hasVariants,
    isActive: product.isActive,
    showOnline: product.showOnline,
    sku: product.sku,
    barcode: product.barcode,
    images: product.images.map((image) => ({ id: image.id, url: image.url })),
    options: product.options,
    variants: product.variants.map((variant) => ({
      id: variant.id,
      key: variant.key,
      optionValues: variant.optionValues,
      price: variant.variantPrice,
      ...(variant.costPrice !== undefined && { costPrice: variant.costPrice }),
      stock: variant.stock,
      imageId: variant.imageId,
      sku: variant.sku,
      barcode: variant.barcode,
      isActive: variant.isActive,
    })),
    stock: product.stock,
    stockLevel: stockLevelFromApi(product.stockLevel),
    createdAt: product.createdAt,
  };
}

/**
 * The body of `POST /products` and `PUT /products/:id`. The backend rejects
 * unknown fields: variants go without `id` or `key` (it matches them by their
 * option values) and point to a photo by its file (`imageFileId`).
 */
export function productBody(
  input: ProductInput,
  fileOfImage: ReadonlyMap<string, string>,
  stockOf?: ReadonlyMap<string, number>,
) {
  return {
    name: input.name,
    categoryId: input.categoryId,
    description: input.description,
    salePrice: input.salePrice,
    ...(input.costPrice !== undefined && { costPrice: input.costPrice }),
    showOnline: input.showOnline,
    sku: input.sku,
    barcode: input.barcode,
    options: input.options,
    variants: input.variants.map((variant) => ({
      optionValues: variant.optionValues,
      price: variant.price,
      ...(typeof variant.costPrice === 'number' && { costPrice: variant.costPrice }),
      sku: variant.sku,
      barcode: variant.barcode,
      imageFileId: variant.imageId ? (fileOfImage.get(variant.imageId) ?? null) : null,
      isActive: variant.isActive,
      ...(stockOf?.has(variant.key) && { stock: stockOf.get(variant.key) }),
    })),
  };
}

const sameOptions = (a: Record<string, string>, b: Record<string, string>) =>
  Object.keys(a).length === Object.keys(b).length && Object.entries(a).every(([name, value]) => b[name] === value);

/**
 * `/v1/products*` (B2). Images have their own endpoints, so saving a product
 * is a short sequence: product, then new images, removals and order, then the
 * variants' photos (a variant can only point to an image that exists).
 */
export class HttpProductsRepository implements ProductsRepository {
  /** `api` sends the business and `branchId`, the active branch (its stock and prices). */
  constructor(
    private readonly api: ApiClient,
    private readonly branchId: string | null = null,
  ) {}

  async list({ q, categoryId, stockLevel, showOnline, includeArchived, page, limit }: ProductQuery): Promise<Page<ProductSummary>> {
    const result = await this.api.get<Page<ApiProduct>>('/products', {
      query: { q, categoryId, stockLevel: stockLevelQuery(stockLevel), showOnline, includeArchived, page, limit },
    });
    const items = result.items.map(productSummaryFromApi);
    if (stockLevel !== 'out') return { ...result, items };
    const out = items.filter((item) => item.stockLevel === 'out');
    return { ...result, items: out, total: result.total <= limit ? out.length : result.total };
  }

  async get(id: string): Promise<Product> {
    return productFromApi(await this.fetch(id));
  }

  async create(input: ProductInput, images: DraftImage[]): Promise<Product> {
    const initial = input.initialStock ?? [];
    const here = initial.filter((entry) => entry.branchId === this.branchId);
    const elsewhere = initial.filter((entry) => entry.branchId !== this.branchId && entry.quantity > 0);
    const stockHere = new Map(here.map((entry) => [entry.variantKey, entry.quantity]));
    const simpleStock = input.variants.length === 0 ? stockHere.get('default') : undefined;

    let product = await this.api.post<ApiProduct>('/products', {
      ...productBody({ ...input, variants: input.variants.map((v) => ({ ...v, imageId: null })) }, new Map(), stockHere),
      ...(simpleStock !== undefined && { stock: simpleStock }),
    });
    if (images.length > 0) {
      const uploaded = await this.uploadNew(product, images);
      product = uploaded.product;
      if (input.variants.some((variant) => variant.imageId)) {
        product = await this.put(product.id, input, uploaded.ids, product.images);
      }
    }
    if (elsewhere.length > 0) await this.receiveInitialStock(product, input, elsewhere);
    return productFromApi(elsewhere.length > 0 ? await this.fetch(product.id) : product);
  }

  async update(id: string, input: ProductInput, images: DraftImage[]): Promise<Product> {
    let current = await this.fetch(id);
    const kept = new Set(images.filter((image) => !image.file).map((image) => image.id));
    for (const image of current.images.filter((image) => !kept.has(image.id))) {
      await this.api.delete(`/products/${encodeURIComponent(id)}/images/${encodeURIComponent(image.id)}`);
    }
    const uploaded = await this.uploadNew(current, images);
    current = uploaded.product;
    const order = images.map((image) => uploaded.ids.get(image.id) ?? image.id);
    if (order.join() !== current.images.map((image) => image.id).join()) {
      await this.api.put(`/products/${encodeURIComponent(id)}/images/order`, { ids: order });
    }
    return productFromApi(await this.put(id, input, uploaded.ids, current.images));
  }

  async bulkUpdate(ids: string[], patch: BulkProductPatch): Promise<void> {
    // One PATCH per product until the backend offers a bulk endpoint (BN7).
    await Promise.all(ids.map((id) => this.api.patch(`/products/${encodeURIComponent(id)}`, patch)));
  }

  async suggestSku(categoryId: string): Promise<string> {
    const { sku } = await this.api.get<{ sku: string }>('/products/suggest-sku', { query: { categoryId } });
    return sku;
  }

  async branchPrices(productId: string): Promise<BranchPrice[]> {
    // Proposed: the product detail lists its branch prices (BN12).
    const detail = await this.api.get<ApiProduct & { branchPrices?: BranchPrice[] }>(
      `/products/${encodeURIComponent(productId)}`,
    );
    return detail.branchPrices ?? [];
  }

  async setBranchPrices(
    branchId: string,
    entries: { productId: string; variantId: string | null; price: number | null }[],
  ): Promise<void> {
    // product.branch_price is a branch permission: the call carries that branch.
    await this.api.put(`/branches/${encodeURIComponent(branchId)}/prices`, { items: entries }, { context: { branchId } });
  }

  private fetch(id: string): Promise<ApiProduct> {
    return this.api.get<ApiProduct>(`/products/${encodeURIComponent(id)}`);
  }

  private put(id: string, input: ProductInput, ids: ReadonlyMap<string, string>, images: ApiProductImage[]) {
    const fileOfImage = new Map(images.map((image) => [image.id, image.fileId]));
    // Draft photo ids → server image ids, so variants can find their file.
    const variants = input.variants.map((variant) => ({
      ...variant,
      imageId: variant.imageId ? (ids.get(variant.imageId) ?? variant.imageId) : null,
    }));
    return this.api.put<ApiProduct>(`/products/${encodeURIComponent(id)}`, productBody({ ...input, variants }, fileOfImage));
  }

  /**
   * Uploads the new files in order. Each upload answers with the whole
   * product; the new photo is the one that was not there before.
   */
  private async uploadNew(product: ApiProduct, images: DraftImage[]): Promise<{ product: ApiProduct; ids: Map<string, string> }> {
    const ids = new Map<string, string>();
    let latest = product;
    for (const image of images) {
      if (!image.file) {
        ids.set(image.id, image.id);
        continue;
      }
      const before = new Set(latest.images.map((existing) => existing.id));
      const body = new FormData();
      body.append('file', image.file);
      latest = await this.api.post<ApiProduct>(`/products/${encodeURIComponent(product.id)}/images`, body);
      const added = latest.images.find((existing) => !before.has(existing.id));
      if (added) ids.set(image.id, added.id);
    }
    return { product: latest, ids };
  }

  /** Initial stock in branches other than the active one: a receipt in each. */
  private async receiveInitialStock(
    product: ApiProduct,
    input: ProductInput,
    entries: NonNullable<ProductInput['initialStock']>,
  ): Promise<void> {
    const variantId = (key: string): string | null | undefined => {
      if (product.variants.length === 0 || key === 'default') return null;
      const draft = input.variants.find((variant) => variant.key === key);
      return draft ? product.variants.find((variant) => sameOptions(variant.optionValues, draft.optionValues))?.id : undefined;
    };
    const byBranch = new Map<string, typeof entries>();
    for (const entry of entries) byBranch.set(entry.branchId, [...(byBranch.get(entry.branchId) ?? []), entry]);
    for (const [branchId, branchEntries] of byBranch) {
      const lines = branchEntries.flatMap((entry) => {
        const id = variantId(entry.variantKey);
        if (id === undefined) return [];
        return [{ productId: product.id, ...(id && { variantId: id }), quantity: entry.quantity }];
      });
      if (lines.length === 0) continue;
      await this.api.post(
        '/stock-movements',
        { id: crypto.randomUUID(), kind: 'receipt', note: 'Stock inicial', lines },
        { context: { branchId } },
      );
    }
  }
}
