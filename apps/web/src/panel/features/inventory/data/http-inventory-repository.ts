import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type {
  InventoryRepository,
  MovementBatch,
  MovementPage,
  MovementQuery,
  StockMovement,
  StockQuery,
  StockRow,
  StockTransfer,
  TransferInput,
  TransferQuery,
} from '../domain/stock';

/** `/v1/stock*`, `/v1/stock-movements` and `/v1/stock-transfers` (B3), with the active branch. */
export class HttpInventoryRepository implements InventoryRepository {
  constructor(private readonly api: ApiClient) {}

  listStock({ q, categoryId, stockLevel, allBranches, needsRestock, variantIds, page, limit }: StockQuery): Promise<Page<StockRow>> {
    // Proposed BN13 (and BN25 for `needsRestock` and `minStock`): variant rows with their stock.
    return this.api.get<Page<StockRow>>('/stock', {
      query: { q, categoryId, stockLevel, allBranches, needsRestock, variantIds: variantIds?.join(','), page, limit },
    });
  }

  recordMovements(batch: MovementBatch, idempotencyKey: string): Promise<StockMovement[]> {
    return this.api.post<StockMovement[]>('/stock-movements', batch, { idempotencyKey });
  }

  listMovements({ productId, variantId, type, from, to, cursor, limit }: MovementQuery): Promise<MovementPage> {
    return this.api.get<MovementPage>('/stock-movements', {
      query: { productId, variantId, type, from, to, cursor, limit },
    });
  }

  listTransfers({ status, direction }: TransferQuery): Promise<StockTransfer[]> {
    return this.api.get<StockTransfer[]>('/stock-transfers', { query: { status, direction } });
  }

  getTransfer(id: string): Promise<StockTransfer> {
    return this.api.get<StockTransfer>(`/stock-transfers/${encodeURIComponent(id)}`);
  }

  createTransfer(input: TransferInput, idempotencyKey: string): Promise<StockTransfer> {
    return this.api.post<StockTransfer>('/stock-transfers', input, { idempotencyKey });
  }

  sendTransfer(id: string): Promise<StockTransfer> {
    return this.api.post<StockTransfer>(`/stock-transfers/${encodeURIComponent(id)}/send`);
  }

  receiveTransfer(
    id: string,
    lines: { variantId: string; quantityReceived: number }[],
    note?: string,
  ): Promise<StockTransfer> {
    return this.api.post<StockTransfer>(`/stock-transfers/${encodeURIComponent(id)}/receive`, { lines, note });
  }

  cancelTransfer(id: string): Promise<StockTransfer> {
    return this.api.post<StockTransfer>(`/stock-transfers/${encodeURIComponent(id)}/cancel`);
  }

  setMinStock(variantId: string, minStock: number | null): Promise<StockRow> {
    return this.api.patch<StockRow>(`/stock/${encodeURIComponent(variantId)}/min`, { minStock });
  }
}
