import { isApiEnabled } from '@/shared/lib/api';

import type { CatalogRepository } from '../domain/catalog-repository';
import { HttpCatalogRepository } from './http-catalog-repository';
import { MockCatalogRepository } from './mock-catalog-repository';

let repository: CatalogRepository | undefined;

/**
 * The catalog source for server components: the backend when
 * `NEXT_PUBLIC_API_URL` is set, the shared mock data otherwise.
 */
export function catalogRepository(): CatalogRepository {
  repository ??= isApiEnabled() ? new HttpCatalogRepository() : new MockCatalogRepository();
  return repository;
}
