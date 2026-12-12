import type { Product, Store } from './entities';

/**
 * Read access to the stores' public catalogs: the mock data or the backend's
 * public API (`HttpCatalogRepository`), same contract for the pages.
 */
export interface CatalogRepository {
  listStores(): Promise<Store[]>;
  getStore(slug: string): Promise<Store | undefined>;
  /** Products of a store, newest first. */
  listProducts(store: Store): Promise<Product[]>;
  getProduct(store: Store, productSlug: string): Promise<Product | undefined>;
}
