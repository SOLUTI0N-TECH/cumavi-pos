import { ApiError, apiFetch } from '@/shared/lib/api';

import type { CatalogRepository } from '../domain/catalog-repository';
import type { PaymentMethod, Product, Store } from '../domain/entities';

/** Seconds a page keeps its catalog before regenerating (ISR). */
export const CATALOG_REVALIDATE_SECONDS = 60;

const DEPARTMENTS: Record<string, string> = {
  beni: 'Beni',
  chuquisaca: 'Chuquisaca',
  cochabamba: 'Cochabamba',
  la_paz: 'La Paz',
  oruro: 'Oruro',
  pando: 'Pando',
  potosi: 'Potosí',
  santa_cruz: 'Santa Cruz',
  tarija: 'Tarija',
};

/** `GET /v1/public/stores/{slug}` (backend `PublicStoreDto`). */
export interface ApiStore {
  id: string;
  slug: string;
  name: string;
  tagline: string | null;
  department: string;
  city: string | null;
  whatsapp: string | null;
  timeZone: string;
  fulfillment: Array<'pickup' | 'delivery'>;
  deliveryBranchId: string | null;
  branches: Array<{
    id: string;
    name: string;
    zone: string | null;
    city: string | null;
    address: string | null;
    location: { lat: number; lng: number } | null;
    pickupEnabled: boolean;
    isDeliveryBranch: boolean;
    openingHours: Array<{ day: number; opens: string; closes: string }>;
  }>;
  paymentMethods: Array<{
    id: string;
    name: string;
    type: PaymentMethod;
    details: string | null;
    qrUrl: string | null;
  }>;
  categories: Array<{ id: string; name: string }>;
}

/** `GET /v1/public/stores/{slug}/products` item (`PublicProductDto`). */
export interface ApiProduct {
  id: string;
  slug: string;
  name: string;
  categoryId: string;
  price: number;
  description: string;
  images: Array<{ id: string; src: string; thumbSrc: string | null }>;
  options: Array<{ name: string; values: string[] }>;
  variants: Array<{
    id: string;
    optionValues: Record<string, string>;
    price: number;
    stock: number;
    imageId: string | null;
  }>;
  stock: number;
  createdAt: string;
}

interface Page<T> {
  items: T[];
  total: number;
  page: number;
  limit: number;
}

export function toStore(api: ApiStore): Store {
  // Data shown as "the store": the branch that delivers, or the first one.
  const main =
    api.branches.find((branch) => branch.id === api.deliveryBranchId) ??
    api.branches[0];
  const supported = new Set<PaymentMethod>(['cash', 'qr', 'card', 'bankTransfer', 'other']);
  const paymentOptions = api.paymentMethods.filter((m) => supported.has(m.type));
  return {
    id: api.id,
    slug: api.slug,
    name: api.name,
    tagline: api.tagline ?? '',
    department: DEPARTMENTS[api.department] ?? api.department,
    city: main?.city ?? api.city ?? '',
    zone: main?.zone ?? '',
    address: main?.address ?? '',
    location: main?.location ?? { lat: 0, lng: 0 },
    whatsapp: api.whatsapp ?? '',
    timeZone: api.timeZone,
    openingHours: main?.openingHours ?? [],
    paymentMethods: [...new Set(paymentOptions.map((m) => m.type))],
    paymentOptions: paymentOptions.map((m) => ({
      id: m.id,
      type: m.type,
      name: m.name,
      details: m.details,
      qrUrl: m.qrUrl,
    })),
    fulfillment: api.fulfillment,
    branches: api.branches.map((branch) => ({
      id: branch.id,
      name: branch.name,
      address: branch.address ?? '',
      pickupEnabled: branch.pickupEnabled,
      isDeliveryBranch: branch.isDeliveryBranch,
    })),
    categories: api.categories,
  };
}

export function toProduct(storeId: string, api: ApiProduct): Product {
  return {
    id: api.id,
    storeId,
    slug: api.slug,
    name: api.name,
    categoryId: api.categoryId,
    price: api.price,
    description: api.description,
    images: api.images.map((image) => ({ id: image.id, src: image.src })),
    createdAt: api.createdAt,
    options: api.options,
    variants: api.variants.map((variant) => ({
      id: variant.id,
      optionValues: variant.optionValues,
      stock: variant.stock,
      imageId: variant.imageId ?? undefined,
      price: variant.price !== api.price ? variant.price : undefined,
    })),
    stock: api.stock,
  };
}

/**
 * Catalog from the backend's public API. Server components only: responses
 * are cached and regenerated every `CATALOG_REVALIDATE_SECONDS`.
 */
export class HttpCatalogRepository implements CatalogRepository {
  constructor(private readonly fetcher: typeof fetch = fetch) {}

  private get<T>(path: string): Promise<T> {
    return apiFetch<T>(path, { next: { revalidate: CATALOG_REVALIDATE_SECONDS } }, this.fetcher);
  }

  async listStores(): Promise<Store[]> {
    const summaries = await this.get<Array<{ slug: string }>>('/public/stores');
    const stores = await Promise.all(summaries.map((s) => this.getStore(s.slug)));
    return stores.filter((store): store is Store => store !== undefined);
  }

  async getStore(slug: string): Promise<Store | undefined> {
    try {
      return toStore(await this.get<ApiStore>(`/public/stores/${encodeURIComponent(slug)}`));
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    }
  }

  /** Every product of the store (the catalog is filtered on the client). */
  async listProducts(store: Store): Promise<Product[]> {
    const products: Product[] = [];
    for (let page = 1; ; page++) {
      const result = await this.get<Page<ApiProduct>>(
        `/public/stores/${encodeURIComponent(store.slug)}/products?limit=100&page=${page}`,
      );
      products.push(...result.items.map((item) => toProduct(store.id, item)));
      if (products.length >= result.total || result.items.length === 0) break;
    }
    return products;
  }

  async getProduct(store: Store, productSlug: string): Promise<Product | undefined> {
    try {
      const product = await this.get<ApiProduct>(
        `/public/stores/${encodeURIComponent(store.slug)}/products/${encodeURIComponent(productSlug)}`,
      );
      return toProduct(store.id, product);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    }
  }
}
