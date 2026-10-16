import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type { CategoriesRepository, Category } from '../domain/category';
import type {
  BranchPrice,
  BulkProductPatch,
  DraftImage,
  Product,
  ProductImage,
  ProductInput,
  ProductQuery,
  ProductsRepository,
  ProductSummary,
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

/**
 * `/v1/products*` (B2). Images have their own endpoints, so saving a product
 * is a short sequence: product, then new images, removals and order, then the
 * variants' photos (a variant can only point to an image that exists).
 */
export class HttpProductsRepository implements ProductsRepository {
  /** `api` sends the business and the active branch (stock and prices of that branch). */
  constructor(private readonly api: ApiClient) {}

  list({ q, categoryId, stockLevel, showOnline, includeArchived, page, limit }: ProductQuery): Promise<Page<ProductSummary>> {
    return this.api.get<Page<ProductSummary>>('/products', {
      query: { q, categoryId, stockLevel, showOnline, includeArchived, page, limit },
    });
  }

  get(id: string): Promise<Product> {
    return this.api.get<Product>(`/products/${encodeURIComponent(id)}`);
  }

  async create(input: ProductInput, images: DraftImage[]): Promise<Product> {
    const { variantImages, input: withoutImages } = splitVariantImages(input);
    const created = await this.api.post<Product>('/products', withoutImages);
    const ids = await this.uploadNew(created.id, images);
    if (images.length === 0 && variantImages.size === 0) return created;
    return this.putWithImages(created.id, withoutImages, variantImages, ids);
  }

  async update(id: string, input: ProductInput, images: DraftImage[]): Promise<Product> {
    const current = await this.get(id);
    const kept = new Set(images.filter((image) => !image.file).map((image) => image.id));
    await Promise.all(
      current.images
        .filter((image) => !kept.has(image.id))
        .map((image) => this.api.delete(`/products/${encodeURIComponent(id)}/images/${encodeURIComponent(image.id)}`)),
    );
    const ids = await this.uploadNew(id, images);
    const order = images.map((image) => ids.get(image.id) ?? image.id);
    if (order.join() !== current.images.map((image) => image.id).join()) {
      await this.api.put(`/products/${encodeURIComponent(id)}/images/order`, { ids: order });
    }
    const { variantImages, input: withoutImages } = splitVariantImages(input);
    return this.putWithImages(id, withoutImages, variantImages, ids);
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
    const detail = await this.api.get<Product & { branchPrices?: BranchPrice[] }>(
      `/products/${encodeURIComponent(productId)}`,
    );
    return detail.branchPrices ?? [];
  }

  async setBranchPrices(
    branchId: string,
    entries: { productId: string; variantId: string | null; price: number | null }[],
  ): Promise<void> {
    // product.branch_price is a branch permission: the call carries that branch.
    await this.api.put(`/branches/${encodeURIComponent(branchId)}/prices`, entries, { context: { branchId } });
  }

  /** Uploads the new files in order; returns draft id → server id for every image. */
  private async uploadNew(productId: string, images: DraftImage[]): Promise<Map<string, string>> {
    const ids = new Map<string, string>();
    for (const image of images) {
      if (!image.file) {
        ids.set(image.id, image.id);
        continue;
      }
      const body = new FormData();
      body.append('file', image.file);
      const uploaded = await this.api.post<ProductImage>(`/products/${encodeURIComponent(productId)}/images`, body);
      ids.set(image.id, uploaded.id);
    }
    return ids;
  }

  private putWithImages(
    id: string,
    input: ProductInput,
    variantImages: Map<string, string>,
    ids: Map<string, string>,
  ): Promise<Product> {
    return this.api.put<Product>(`/products/${encodeURIComponent(id)}`, {
      ...input,
      variants: input.variants.map((variant) => {
        const draftImage = variantImages.get(variant.key);
        return { ...variant, imageId: draftImage ? (ids.get(draftImage) ?? null) : null };
      }),
    });
  }
}

/** Variant photos may point to images not uploaded yet: send them in a second step. */
function splitVariantImages(input: ProductInput): { input: ProductInput; variantImages: Map<string, string> } {
  const variantImages = new Map<string, string>();
  for (const variant of input.variants) if (variant.imageId) variantImages.set(variant.key, variant.imageId);
  return {
    input: { ...input, variants: input.variants.map((variant) => ({ ...variant, imageId: null })) },
    variantImages,
  };
}
