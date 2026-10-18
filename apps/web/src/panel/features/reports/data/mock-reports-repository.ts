import { mockCashSessions } from '@/panel/features/cash/data/mock-cash-repository';
import { mockCatalogState } from '@/panel/features/catalog/data/mock-catalog-repository';
import { mockStockRows } from '@/panel/features/inventory/data/mock-inventory-repository';
import { mockPurchasesState } from '@/panel/features/purchases/data/demo-purchases';
import { payablesOf } from '@/panel/features/purchases/domain/purchase';
import { catalogPicks, mockSalesState } from '@/panel/features/sales/data/demo-sales';
import { boliviaToday } from '@/panel/shared/dates';
import { mockDelay } from '@/panel/shared/mock-delay';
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
} from '../domain/report';

// Demo reports, computed with the report rules over the other demos (sales,
// cash sessions, stock, purchases), so every number matches its section.

export class MockReportsRepository implements ReportsRepository {
  constructor(
    private readonly businessId: string,
    /** report.financial: costs and margins in the product report (REP-R3). */
    private readonly financial: boolean,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async sales(query: ReportQuery, groupBy: GroupBy): Promise<SalesReport> {
    await this.delay();
    return salesReport(mockSalesState(this.businessId), query, groupBy, this.lookup());
  }

  async products(query: ReportQuery, sort: ProductSort): Promise<ProductReportRow[]> {
    await this.delay();
    return productsReport(mockSalesState(this.businessId), query, this.lookup(), { sort, withCost: this.financial });
  }

  async margin(query: ReportQuery, groupBy: GroupBy): Promise<MarginReport> {
    await this.delay();
    return marginReport(mockSalesState(this.businessId), query, groupBy, this.lookup());
  }

  async cash(query: ReportQuery): Promise<CashReport> {
    await this.delay();
    return cashReport(mockCashSessions(this.businessId), query);
  }

  async inventory(branchId?: string): Promise<InventoryReport> {
    await this.delay();
    const catalog = mockCatalogState(this.businessId);
    const prices = new Map(catalogPicks(this.businessId).map((pick) => [pick.variantId, pick.price]));
    const branches = [...new Set(catalog.products.flatMap((product) => Object.keys(product.stockByBranch)))].filter(
      (id) => !branchId || id === branchId,
    );
    const lookup = this.lookup();
    return inventoryReport(
      branches.flatMap((id) =>
        mockStockRows(this.businessId, id).map((row) => ({
          branchId: id,
          categoryId: row.categoryId,
          categoryName: lookup.categoryName(row.categoryId),
          stock: row.stock,
          unitCost: row.unitCost ?? null,
          price: prices.get(row.variantId) ?? 0,
        })),
      ),
    );
  }

  async payables(): Promise<PayablesAging> {
    await this.delay();
    const today = boliviaToday();
    return payablesAging(payablesOf(mockPurchasesState(this.businessId).orders, today), today);
  }

  private lookup(): CategoryLookup {
    const catalog = mockCatalogState(this.businessId);
    const categoryOfProduct = new Map(catalog.products.map((product) => [product.id, product.categoryId]));
    const names = new Map(catalog.categories.map((category) => [category.id, category.name]));
    return {
      categoryOf: (productId) => categoryOfProduct.get(productId) ?? 'none',
      categoryName: (categoryId) => names.get(categoryId) ?? '—',
    };
  }
}
