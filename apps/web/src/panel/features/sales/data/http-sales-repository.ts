import type { ApiClient } from '@cumavi-pos/api-client';

import type {
  ReturnQuery,
  Sale,
  SaleQuery,
  SaleReceipt,
  SaleReturn,
  SalesPage,
  SalesRepository,
  SalesSummary,
} from '../domain/sale';

/** The API's `to` is exclusive; the panel's dates are inclusive. */
function nextDay(date: string | undefined): string | undefined {
  if (!date) return undefined;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** `/v1/sales*` and `/v1/returns` (B5), with the active branch. */
export class HttpSalesRepository implements SalesRepository {
  constructor(private readonly api: ApiClient) {}

  list({ from, to, paymentMethodId, status, cashRegisterId, number, cursor, limit }: SaleQuery): Promise<SalesPage> {
    return this.api.get<SalesPage>('/sales', {
      query: { from, to: nextDay(to), paymentMethodId, status, cashRegisterId, number, cursor, limit },
    });
  }

  get(id: string): Promise<Sale> {
    return this.api.get<Sale>(`/sales/${encodeURIComponent(id)}`);
  }

  cancel(id: string, reason: string, idempotencyKey: string): Promise<Sale> {
    return this.api.post<Sale>(`/sales/${encodeURIComponent(id)}/cancel`, { reason }, { idempotencyKey });
  }

  summary(range: { from: string; to: string; previousFrom: string; previousTo: string }): Promise<SalesSummary> {
    // Proposed BN17: the period and the previous one in a single call.
    return this.api.get<SalesSummary>('/sales/summary', {
      query: {
        from: range.from,
        to: nextDay(range.to),
        previousFrom: range.previousFrom,
        previousTo: nextDay(range.previousTo),
      },
    });
  }

  receipt(id: string): Promise<SaleReceipt> {
    return this.api.get<SaleReceipt>(`/sales/${encodeURIComponent(id)}/receipt`);
  }

  listReturns({ from, to, cursor, limit }: ReturnQuery): Promise<{ items: SaleReturn[]; nextCursor: string | null }> {
    return this.api.get<{ items: SaleReturn[]; nextCursor: string | null }>('/returns', {
      query: { from, to: nextDay(to), cursor, limit },
    });
  }
}
