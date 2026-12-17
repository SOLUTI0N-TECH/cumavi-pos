import { type ApiClient, withContext } from '@cumavi-pos/api-client';

import { type ApiProduct } from '@/panel/features/catalog/data/http-catalog-repository';
import { sessionFromApi } from '@/panel/features/cash/data/http-cash-repository';
import { HttpPurchasesRepository } from '@/panel/features/purchases/data/http-purchases-repository';
import { type ApiReturn, type ApiSale, saleFromApi } from '@/panel/features/sales/data/http-sales-repository';
import type { Sale } from '@/panel/features/sales/domain/sale';
import { boliviaToday } from '@/panel/shared/dates';
import {
  cashReport,
  type CashReport,
  type CategoryLookup,
  type GroupBy,
  inventoryReport,
  type InventoryReport,
  marginReport,
  type MarginReport,
  type PayablesAging,
  payablesAging,
  type ProductReportRow,
  type ProductSort,
  productsReport,
  type ReportQuery,
  type ReportsRepository,
  salesReport,
  type SalesReport,
  type StockValueRow,
} from '../domain/report';

/** Pages of 100 walked per list (2.000 sales or sessions per branch and range). */
const PAGE_SIZE = 100;
const MAX_PAGES = 20;

/** `YYYY-MM-DD` moved some days. */
export function shiftDay(day: string, days: number): string {
  const date = new Date(`${day}T00:00:00Z`);
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}

/**
 * The backend filters by UTC dates and Bolivia is UTC−4: ask a day wider on
 * each side and let the report rules keep the Bolivian days of the range.
 */
export const widened = ({ from, to }: ReportQuery) => ({ from: shiftDay(from, -1), to: shiftDay(to, 2) });

/** One stock value row per variant (or simple product) of a branch. */
export function stockValueRows(products: readonly ApiProduct[], branchId: string, categoryName: (id: string) => string): StockValueRow[] {
  return products
    .filter((product) => product.isActive)
    .flatMap((product) => {
      const base = { branchId, categoryId: product.categoryId, categoryName: categoryName(product.categoryId) };
      if (!product.hasVariants) {
        return [{ ...base, stock: product.stock, unitCost: product.costPrice ?? null, price: product.salePrice }];
      }
      return product.variants
        .filter((variant) => variant.isActive)
        .map((variant) => ({
          ...base,
          stock: variant.stock,
          unitCost: variant.costPrice ?? product.costPrice ?? null,
          price: variant.price,
        }));
    });
}

/**
 * Reports computed from the backend's own lists, with the same rules the
 * demo data uses (docs/modulos/reportes.md), while `/v1/reports/*` (B10,
 * BN27) does not exist. Every branch the member may use, or `branchId`.
 */
export class HttpReportsRepository implements ReportsRepository {
  constructor(
    private readonly api: ApiClient,
    /** Branches the member may use: "every branch" means these. */
    private readonly branchIds: readonly string[],
    /** report.financial: costs and margins in the product report (REP-R3). */
    private readonly financial: boolean,
  ) {}

  async sales(query: ReportQuery, groupBy: GroupBy): Promise<SalesReport> {
    const [sales, lookup] = await Promise.all([this.salesOf(query), this.lookup()]);
    return salesReport(sales, query, groupBy, lookup);
  }

  async products(query: ReportQuery, sort: ProductSort): Promise<ProductReportRow[]> {
    const [sales, lookup] = await Promise.all([this.salesOf(query), this.lookup()]);
    return productsReport(sales, query, lookup, { sort, withCost: this.financial });
  }

  async margin(query: ReportQuery, groupBy: GroupBy): Promise<MarginReport> {
    const [sales, lookup] = await Promise.all([this.salesOf(query), this.lookup()]);
    return marginReport(sales, query, groupBy, lookup);
  }

  async cash(query: ReportQuery): Promise<CashReport> {
    // Sessions opened a few days before the range may close inside it.
    const range = { from: shiftDay(query.from, -7), to: shiftDay(query.to, 2) };
    const sessions = await Promise.all(
      this.scope(query).map((branchId) =>
        this.walk<Parameters<typeof sessionFromApi>[0]>(this.inBranch(branchId), '/cash-sessions', { status: 'closed', ...range }),
      ),
    );
    return cashReport(sessions.flat().map((session) => sessionFromApi(session)), query);
  }

  async inventory(branchId?: string): Promise<InventoryReport> {
    const branches = branchId ? [branchId] : this.branchIds;
    const [lookup, ...perBranch] = await Promise.all([
      this.lookup(),
      ...branches.map(async (id) => ({ id, products: await this.productsOf(this.inBranch(id)) })),
    ]);
    return inventoryReport(perBranch.flatMap(({ id, products }) => stockValueRows(products, id, lookup.categoryName)));
  }

  async payables(): Promise<PayablesAging> {
    const today = boliviaToday();
    return payablesAging(await new HttpPurchasesRepository(this.api).listPayables(), today);
  }

  private scope(query: ReportQuery): readonly string[] {
    return query.branchId ? [query.branchId] : this.branchIds;
  }

  private inBranch(branchId: string): ApiClient {
    return withContext(this.api, { branchId });
  }

  /**
   * Sales of the range in each branch, plus the older sales that had a
   * return inside the range (REP-R2: a return counts on the day it happens).
   */
  private async salesOf(query: ReportQuery): Promise<Sale[]> {
    const range = widened(query);
    const perBranch = await Promise.all(
      this.scope(query).map(async (branchId) => {
        const api = this.inBranch(branchId);
        const [sales, returns] = await Promise.all([
          this.walk<ApiSale>(api, '/sales', range),
          api.get<ApiReturn[]>('/returns', { query: range }),
        ]);
        const known = new Set(sales.map((sale) => sale.id));
        const older = [...new Set(returns.map((entry) => entry.saleId))].filter((id) => !known.has(id));
        const extra = await Promise.all(older.map((id) => api.get<ApiSale>(`/sales/${encodeURIComponent(id)}`)));
        return [...sales, ...extra];
      }),
    );
    return perBranch.flat().map((sale) => saleFromApi(sale, '', false));
  }

  private lookupPromise: Promise<CategoryLookup> | null = null;

  /** Product → category and category names, once per repository. */
  private lookup(): Promise<CategoryLookup> {
    this.lookupPromise ??= Promise.all([
      this.productsOf(this.api),
      this.api.get<{ id: string; name: string }[]>('/categories', { query: { includeArchived: true } }),
    ]).then(([products, categories]) => {
      const categoryOfProduct = new Map(products.map((product) => [product.id, product.categoryId]));
      const names = new Map(categories.map((category) => [category.id, category.name]));
      return {
        categoryOf: (productId) => categoryOfProduct.get(productId) ?? 'none',
        categoryName: (categoryId) => names.get(categoryId) ?? '—',
      };
    });
    return this.lookupPromise;
  }

  /** Every product of the catalog, with the stock and prices of the client's branch. */
  private async productsOf(api: ApiClient): Promise<ApiProduct[]> {
    const products: ApiProduct[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await api.get<{ items: ApiProduct[]; total: number }>('/products', {
        query: { includeArchived: true, page, limit: PAGE_SIZE },
      });
      products.push(...result.items);
      if (products.length >= result.total || result.items.length === 0) break;
    }
    return products;
  }

  private async walk<T>(api: ApiClient, path: string, query: Record<string, string>): Promise<T[]> {
    const items: T[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const result = await api.get<{ items: T[]; nextCursor: string | null }>(path, { query: { ...query, cursor, limit: PAGE_SIZE } });
      items.push(...result.items);
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    return items;
  }
}
