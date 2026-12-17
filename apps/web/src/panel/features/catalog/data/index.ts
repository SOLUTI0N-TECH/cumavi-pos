import type { ApiClient } from '@cumavi-pos/api-client';

import { usesMockData } from '@/panel/shared/config';
import type { CategoriesRepository } from '../domain/category';
import type { ProductsRepository } from '../domain/product';
import { HttpCategoriesRepository, HttpProductsRepository } from './http-catalog-repository';
import { MockCategoriesRepository, MockProductsRepository } from './mock-catalog-repository';

/** Demo data or the API, per NEXT_PUBLIC_DATA_SOURCE / NEXT_PUBLIC_MOCK_MODULES. */
export function categoriesRepository(api: ApiClient, businessId: string): CategoriesRepository {
  return usesMockData('catalog') ? new MockCategoriesRepository(businessId) : new HttpCategoriesRepository(api);
}

/** `api` must carry the active branch: stock and prices are those of that branch. */
export function productsRepository(api: ApiClient, businessId: string, branchId: string | null): ProductsRepository {
  return usesMockData('catalog') ? new MockProductsRepository(businessId, branchId) : new HttpProductsRepository(api, branchId);
}
