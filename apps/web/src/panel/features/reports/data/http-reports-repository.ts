import type { ApiClient } from '@cumavi-pos/api-client';

import type {
  CashReport,
  GroupBy,
  InventoryReport,
  MarginReport,
  PayablesAging,
  ProductReportRow,
  ProductSort,
  ReportQuery,
  ReportsRepository,
  SalesReport,
} from '../domain/report';

/** `/v1/reports/*` (B10, proposed BN27): every branch the member may see, or `branchId`. */
export class HttpReportsRepository implements ReportsRepository {
  constructor(private readonly api: ApiClient) {}

  sales({ from, to, branchId }: ReportQuery, groupBy: GroupBy): Promise<SalesReport> {
    return this.api.get<SalesReport>('/reports/sales', { query: { from, to, branchId, groupBy } });
  }

  products({ from, to, branchId }: ReportQuery, sort: ProductSort): Promise<ProductReportRow[]> {
    return this.api.get<ProductReportRow[]>('/reports/products', { query: { from, to, branchId, sort } });
  }

  margin({ from, to, branchId }: ReportQuery, groupBy: GroupBy): Promise<MarginReport> {
    return this.api.get<MarginReport>('/reports/margin', { query: { from, to, branchId, groupBy } });
  }

  cash({ from, to, branchId }: ReportQuery): Promise<CashReport> {
    return this.api.get<CashReport>('/reports/cash', { query: { from, to, branchId } });
  }

  inventory(branchId?: string): Promise<InventoryReport> {
    return this.api.get<InventoryReport>('/reports/inventory', { query: { branchId } });
  }

  payables(): Promise<PayablesAging> {
    return this.api.get<PayablesAging>('/reports/payables');
  }
}
