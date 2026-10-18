import type { ApiClient } from '@cumavi-pos/api-client';

import type { CountInput, CountsRepository, CountSummary, InventoryCount } from '../domain/count';

/** `/v1/inventory-counts*` (B10, proposed BN26) with the active branch. */
export class HttpCountsRepository implements CountsRepository {
  constructor(private readonly api: ApiClient) {}

  listCounts(): Promise<CountSummary[]> {
    return this.api.get<CountSummary[]>('/inventory-counts');
  }

  getCount(id: string): Promise<InventoryCount> {
    return this.api.get<InventoryCount>(`/inventory-counts/${encodeURIComponent(id)}`);
  }

  createCount(input: CountInput, idempotencyKey: string): Promise<InventoryCount> {
    return this.api.post<InventoryCount>('/inventory-counts', input, { idempotencyKey });
  }

  saveCount(id: string, lines: { lineId: string; counted: number | null }[]): Promise<InventoryCount> {
    return this.api.put<InventoryCount>(`/inventory-counts/${encodeURIComponent(id)}/lines`, { lines });
  }

  applyCount(id: string): Promise<InventoryCount> {
    return this.api.post<InventoryCount>(`/inventory-counts/${encodeURIComponent(id)}/apply`);
  }

  cancelCount(id: string): Promise<InventoryCount> {
    return this.api.post<InventoryCount>(`/inventory-counts/${encodeURIComponent(id)}/cancel`);
  }
}
