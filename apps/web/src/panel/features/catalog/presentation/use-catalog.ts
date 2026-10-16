'use client';

import { keepPreviousData, useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import { useActiveBusiness } from '@/panel/features/business/presentation/active-business';
import { panelKeys } from '@/panel/shared/query-keys';
import { categoriesRepository, productsRepository } from '../data';
import type { BulkProductPatch, DraftImage, ProductInput, ProductQuery } from '../domain/product';

function useRepositories() {
  const { api, business, branch } = useActiveBusiness();
  const branchId = branch?.id ?? null;
  return useMemo(
    () => ({
      businessId: business.id,
      branchId,
      categories: categoriesRepository(api, business.id),
      products: productsRepository(api, business.id, branchId),
    }),
    [api, business.id, branchId],
  );
}

/** Categories in their order; archived ones only when asked (the Categorías page). */
export function useCategories(includeArchived = false) {
  const { categories, businessId } = useRepositories();
  return useQuery({
    queryKey: [...panelKeys.categories(businessId), { includeArchived }],
    queryFn: () => categories.list(includeArchived),
  });
}

export function useCategoryMutations() {
  const { categories, businessId } = useRepositories();
  const queryClient = useQueryClient();
  const refresh = () => queryClient.invalidateQueries({ queryKey: panelKeys.categories(businessId) });
  return {
    create: useMutation({ mutationFn: (name: string) => categories.create(name), onSuccess: refresh }),
    rename: useMutation({
      mutationFn: ({ id, name }: { id: string; name: string }) => categories.rename(id, name),
      onSuccess: refresh,
    }),
    setArchived: useMutation({
      mutationFn: ({ id, isArchived }: { id: string; isArchived: boolean }) => categories.setArchived(id, isArchived),
      onSuccess: refresh,
    }),
    reorder: useMutation({ mutationFn: (ids: string[]) => categories.reorder(ids), onSettled: refresh }),
  };
}

/** A page of products with the stock and prices of the active branch; keeps the last page while filtering. */
export function useProducts(query: ProductQuery) {
  const { products, businessId, branchId } = useRepositories();
  return useQuery({
    queryKey: panelKeys.productList(businessId, branchId, query),
    queryFn: () => products.list(query),
    placeholderData: keepPreviousData,
  });
}

export function useProduct(id: string | null) {
  const { products, businessId, branchId } = useRepositories();
  return useQuery({
    queryKey: panelKeys.product(businessId, branchId, id ?? ''),
    queryFn: () => products.get(id!),
    enabled: Boolean(id),
  });
}

export function useBranchPrices(productId: string, enabled: boolean) {
  const { products, businessId } = useRepositories();
  return useQuery({
    queryKey: panelKeys.branchPrices(businessId, productId),
    queryFn: () => products.branchPrices(productId),
    enabled,
  });
}

/** Product mutations; each refreshes products and the category counts. */
export function useProductMutations() {
  const { products, businessId } = useRepositories();
  const queryClient = useQueryClient();
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: panelKeys.products(businessId) }),
      queryClient.invalidateQueries({ queryKey: panelKeys.categories(businessId) }),
    ]);
  return {
    create: useMutation({
      mutationFn: ({ input, images }: { input: ProductInput; images: DraftImage[] }) => products.create(input, images),
      onSuccess: refresh,
    }),
    update: useMutation({
      mutationFn: ({ id, input, images }: { id: string; input: ProductInput; images: DraftImage[] }) =>
        products.update(id, input, images),
      onSuccess: refresh,
    }),
    bulkUpdate: useMutation({
      mutationFn: ({ ids, patch }: { ids: string[]; patch: BulkProductPatch }) => products.bulkUpdate(ids, patch),
      onSettled: refresh,
    }),
    setBranchPrices: useMutation({
      mutationFn: ({
        branchId,
        entries,
      }: {
        branchId: string;
        entries: { productId: string; variantId: string | null; price: number | null }[];
      }) => products.setBranchPrices(branchId, entries),
      onSuccess: refresh,
    }),
  };
}

/** Next free SKU of a category, asked on demand ("Sugerir"). */
export function useSuggestSku() {
  const { products } = useRepositories();
  return useMutation({ mutationFn: (categoryId: string) => products.suggestSku(categoryId) });
}

/** Every product of the current filters, page by page, for the CSV export. */
export function useFetchAllProducts() {
  const { products } = useRepositories();
  return async (filters: Partial<ProductQuery>) => {
    const query = { ...filters, page: undefined, limit: undefined };
    const limit = 100;
    const first = await products.list({ ...query, page: 1, limit });
    const items = [...first.items];
    for (let page = 2; items.length < first.total && page <= 50; page += 1) {
      items.push(...(await products.list({ ...query, page, limit })).items);
    }
    return items;
  };
}
