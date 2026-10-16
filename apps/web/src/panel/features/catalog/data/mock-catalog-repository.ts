import { ApiError, type Page } from '@cumavi-pos/api-client';

import { slugify } from '@/panel/features/settings/domain/business-profile';
import { mockDelay } from '@/panel/shared/mock-delay';
import { type CategoriesRepository, type Category, categoryNameProblem, isCategoryNameTaken } from '../domain/category';
import { nextSku, normalizeCode, normalizeText, skuPrefix } from '../domain/codes';
import {
  type BranchPrice,
  type BulkProductPatch,
  type DraftImage,
  type Product,
  type ProductImage,
  type ProductInput,
  type ProductQuery,
  type ProductsRepository,
  type ProductSummary,
  stockLevelOf,
} from '../domain/product';
import { DEFAULT_VARIANT_KEY } from '../domain/product-draft';
import { type CatalogState, demoCatalog, type StoredProduct } from './demo-catalog';

// Demo catalog in memory, per business, with the rules and error codes of the
// API (productos.md §4, categorias.md §4). The low-stock threshold is the
// default of business_settings.

export const LOW_STOCK_THRESHOLD = 5;
const states = new Map<string, CatalogState>();
let counter = 0;

function stateOf(businessId: string): CatalogState {
  let state = states.get(businessId);
  if (!state) {
    state = businessId === 'business-illimani' ? demoCatalog() : { categories: [], products: [] };
    states.set(businessId, state);
  }
  return state;
}

/** Demo catalog of a business, shared with the inventory mock (stock lives here). */
export function mockCatalogState(businessId: string): CatalogState {
  return stateOf(businessId);
}

/** Replaces the demo data of a business, for tests. */
export function resetMockCatalog(businessId: string, state: CatalogState = demoCatalog()): void {
  states.set(businessId, state);
}

const error = (status: number, code: string, details?: Record<string, unknown>) =>
  new ApiError({ status, code, message: code, details });

export class MockCategoriesRepository implements CategoriesRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(includeArchived: boolean): Promise<Category[]> {
    await this.delay();
    const state = stateOf(this.businessId);
    return state.categories
      .filter((category) => includeArchived || !category.isArchived)
      .sort((a, b) => a.sortOrder - b.sortOrder)
      .map((category) => ({
        ...category,
        productCount: state.products.filter((product) => product.categoryId === category.id && product.isActive)
          .length,
      }));
  }

  async create(name: string): Promise<Category> {
    await this.delay();
    const state = stateOf(this.businessId);
    this.assertName(name);
    const category: Category = {
      id: `category-${(counter += 1)}`,
      name: name.trim(),
      // CAT-R4: new categories go last.
      sortOrder: Math.max(0, ...state.categories.map((candidate) => candidate.sortOrder)) + 1,
      isArchived: false,
      productCount: 0,
    };
    state.categories.push(category);
    return { ...category };
  }

  async rename(id: string, name: string): Promise<Category> {
    await this.delay();
    const category = this.find(id);
    this.assertName(name, id);
    category.name = name.trim();
    return { ...category };
  }

  async setArchived(id: string, isArchived: boolean): Promise<Category> {
    await this.delay();
    const category = this.find(id);
    category.isArchived = isArchived;
    if (!isArchived) {
      const state = stateOf(this.businessId);
      category.sortOrder = Math.max(0, ...state.categories.map((candidate) => candidate.sortOrder)) + 1;
    }
    return { ...category };
  }

  async reorder(ids: string[]): Promise<void> {
    await this.delay();
    const active = stateOf(this.businessId).categories.filter((category) => !category.isArchived);
    // CAT-R5: the complete list of non-archived ids.
    if (ids.length !== active.length || ids.some((id) => !active.some((category) => category.id === id))) {
      throw error(404, 'categoryNotFound');
    }
    ids.forEach((id, index) => {
      this.find(id).sortOrder = index + 1;
    });
  }

  private find(id: string): Category {
    const category = stateOf(this.businessId).categories.find((candidate) => candidate.id === id);
    if (!category) throw error(404, 'categoryNotFound');
    return category;
  }

  private assertName(name: string, exceptId?: string): void {
    if (categoryNameProblem(name)) throw error(422, 'categoryNameInvalid');
    if (isCategoryNameTaken(stateOf(this.businessId).categories, name, exceptId)) throw error(409, 'categoryNameTaken');
  }
}

export class MockProductsRepository implements ProductsRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(query: ProductQuery): Promise<Page<ProductSummary>> {
    await this.delay();
    const state = stateOf(this.businessId);
    const needle = normalizeText(query.q ?? '');
    const categoryName = (id: string) => state.categories.find((category) => category.id === id)?.name ?? '';
    const matching = state.products
      .filter((product) => query.includeArchived || product.isActive)
      .filter((product) => !query.categoryId || product.categoryId === query.categoryId)
      .filter((product) => query.showOnline === undefined || product.showOnline === query.showOnline)
      .filter((product) => {
        if (!needle) return true;
        const haystack = [
          product.name,
          categoryName(product.categoryId),
          product.sku,
          product.barcode,
          ...product.variants.flatMap((variant) => [...Object.values(variant.optionValues), variant.sku, variant.barcode]),
        ];
        return haystack.some((value) => value && normalizeText(value).includes(needle));
      })
      .map((product) => this.summary(product))
      .filter((summary) => !query.stockLevel || summary.stockLevel === query.stockLevel)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'));
    const start = (query.page - 1) * query.limit;
    return { items: matching.slice(start, start + query.limit), total: matching.length, page: query.page, limit: query.limit };
  }

  async get(id: string): Promise<Product> {
    await this.delay();
    return this.toProduct(this.find(id));
  }

  async create(input: ProductInput, images: DraftImage[]): Promise<Product> {
    await this.delay();
    const state = stateOf(this.businessId);
    this.assertInput(input);
    const id = `product-new-${(counter += 1)}`;
    const storedImages = this.storeImages(images);
    const baseSlug = slugify(input.name) || id;
    const slug = state.products.some((product) => product.slug === baseSlug) ? `${baseSlug}-${counter}` : baseSlug;
    const stored: StoredProduct = {
      ...this.fromInput(id, input, storedImages),
      slug,
      isActive: true,
      createdAt: new Date().toISOString(),
      stockByBranch: {},
      branchPrices: [],
    };
    // PRO-R10: initial stock per branch becomes `initial` movements.
    for (const entry of input.initialStock ?? []) {
      stored.stockByBranch[entry.branchId] ??= {};
      stored.stockByBranch[entry.branchId]![entry.variantKey] = entry.quantity;
    }
    state.products.push(stored);
    return this.toProduct(stored);
  }

  async update(id: string, input: ProductInput, images: DraftImage[]): Promise<Product> {
    await this.delay();
    const stored = this.find(id);
    this.assertInput(input, id);
    const next = this.fromInput(id, input, this.storeImages(images));
    // PRO-R4: variants keep their id; PRO-R10: editing never changes stock.
    next.variants = next.variants.map((variant) => ({
      ...variant,
      id: stored.variants.find((previous) => previous.key === variant.key)?.id ?? variant.id,
    }));
    Object.assign(stored, next);
    return this.toProduct(stored);
  }

  async bulkUpdate(ids: string[], patch: BulkProductPatch): Promise<void> {
    await this.delay();
    if (patch.categoryId && !stateOf(this.businessId).categories.some((category) => category.id === patch.categoryId)) {
      throw error(422, 'categoryRequired');
    }
    for (const id of ids) Object.assign(this.find(id), patch);
  }

  async suggestSku(categoryId: string): Promise<string> {
    await this.delay();
    const state = stateOf(this.businessId);
    const category = state.categories.find((candidate) => candidate.id === categoryId);
    const skus = state.products.flatMap((product) => [product.sku, ...product.variants.map((variant) => variant.sku)]);
    return nextSku(skuPrefix(category?.name ?? ''), skus);
  }

  async branchPrices(productId: string): Promise<BranchPrice[]> {
    await this.delay();
    return this.find(productId).branchPrices.map((price) => ({ ...price }));
  }

  async setBranchPrices(
    branchId: string,
    entries: { productId: string; variantId: string | null; price: number | null }[],
  ): Promise<void> {
    await this.delay();
    for (const entry of entries) {
      const product = this.find(entry.productId);
      product.branchPrices = product.branchPrices.filter(
        (price) => !(price.branchId === branchId && price.variantId === entry.variantId),
      );
      if (entry.price !== null) {
        if (!(entry.price > 0)) throw error(422, 'invalidSalePrice');
        product.branchPrices.push({ branchId, variantId: entry.variantId, price: entry.price });
      }
    }
  }

  private find(id: string): StoredProduct {
    const product = stateOf(this.businessId).products.find((candidate) => candidate.id === id);
    if (!product) throw error(404, 'productNotFound');
    return product;
  }

  /** PRO-R7: codes are unique in the whole business, archived products included. */
  private assertInput(input: ProductInput, exceptId?: string): void {
    const state = stateOf(this.businessId);
    const category = state.categories.find((candidate) => candidate.id === input.categoryId);
    if (!category || (category.isArchived && !exceptId)) throw error(422, 'categoryRequired');
    const codes = [input.sku, input.barcode, ...input.variants.flatMap((variant) => [variant.sku, variant.barcode])]
      .filter((code): code is string => Boolean(code))
      .map(normalizeCode);
    const taken = new Set(
      state.products
        .filter((product) => product.id !== exceptId)
        .flatMap((product) => [product.sku, product.barcode, ...product.variants.flatMap((v) => [v.sku, v.barcode])])
        .filter((code): code is string => Boolean(code)),
    );
    const clash = codes.find((code) => taken.has(code));
    if (clash) throw error(409, 'productCodeTaken', { code: clash });
  }

  /**
   * Images in the draft's order. New files get an id; the browser's preview
   * URL stands in for the server's. `ids` maps draft ids to stored ids.
   */
  private storeImages(images: DraftImage[]): { list: ProductImage[]; ids: Map<string, string> } {
    const ids = new Map<string, string>();
    const list = images.map((image) => {
      const id = image.file ? `image-${(counter += 1)}` : image.id;
      ids.set(image.id, id);
      return { id, url: image.url };
    });
    return { list, ids };
  }

  private fromInput(
    id: string,
    input: ProductInput,
    { list: images, ids: imageIds }: { list: ProductImage[]; ids: Map<string, string> },
  ): Omit<StoredProduct, 'slug' | 'isActive' | 'createdAt' | 'stockByBranch' | 'branchPrices'> {
    return {
      id,
      name: input.name,
      categoryId: input.categoryId,
      description: input.description,
      salePrice: input.salePrice,
      costPrice: input.costPrice ?? null,
      hasVariants: input.variants.length > 0,
      showOnline: input.showOnline,
      sku: input.sku,
      barcode: input.barcode,
      images,
      options: input.options,
      variants: input.variants.map((variant) => ({
        id: variant.id ?? `${id}-variant-${(counter += 1)}`,
        key: variant.key,
        optionValues: variant.optionValues,
        price: variant.price,
        costPrice: variant.costPrice ?? null,
        imageId: variant.imageId ? (imageIds.get(variant.imageId) ?? null) : null,
        sku: variant.sku,
        barcode: variant.barcode,
        isActive: variant.isActive,
      })),
    };
  }

  private stockOf(product: StoredProduct, key: string): number {
    return this.branchId ? (product.stockByBranch[this.branchId]?.[key] ?? 0) : 0;
  }

  private toProduct(stored: StoredProduct): Product {
    const variants = stored.variants.map((variant) => ({
      ...variant,
      optionValues: { ...variant.optionValues },
      stock: this.stockOf(stored, variant.key),
    }));
    const stock = stored.hasVariants
      ? variants.filter((variant) => variant.isActive).reduce((total, variant) => total + variant.stock, 0)
      : this.stockOf(stored, DEFAULT_VARIANT_KEY);
    return {
      id: stored.id,
      name: stored.name,
      slug: stored.slug,
      categoryId: stored.categoryId,
      description: stored.description,
      salePrice: stored.salePrice,
      costPrice: stored.costPrice,
      hasVariants: stored.hasVariants,
      isActive: stored.isActive,
      showOnline: stored.showOnline,
      sku: stored.sku,
      barcode: stored.barcode,
      images: stored.images.map((image) => ({ ...image })),
      options: stored.options.map((option) => ({ name: option.name, values: [...option.values] })),
      variants,
      stock,
      stockLevel: stockLevelOf(stock, LOW_STOCK_THRESHOLD),
      createdAt: stored.createdAt,
    };
  }

  private summary(stored: StoredProduct): ProductSummary {
    const product = this.toProduct(stored);
    const branchPrice = stored.branchPrices.find(
      (price) => price.branchId === this.branchId && price.variantId === null,
    )?.price;
    return {
      id: product.id,
      name: product.name,
      categoryId: product.categoryId,
      // PRO-R9: the list shows the price in force in the active branch.
      salePrice: branchPrice ?? product.salePrice,
      costPrice: product.costPrice,
      hasVariants: product.hasVariants,
      variantCount: product.variants.filter((variant) => variant.isActive).length,
      isActive: product.isActive,
      showOnline: product.showOnline,
      sku: product.sku,
      barcode: product.barcode,
      imageUrl: product.images[0]?.url ?? null,
      stock: product.stock,
      stockLevel: product.stockLevel,
    };
  }
}
