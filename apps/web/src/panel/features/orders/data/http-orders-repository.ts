import type { ApiClient } from '@cumavi-pos/api-client';

import type { Order, OrderEdit, OrderQuery, OrdersRepository, OrderSummary } from '../domain/order';

/** The API's `to` is exclusive; the panel's dates are inclusive. */
function nextDay(date: string | undefined): string | undefined {
  if (!date) return undefined;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** `/v1/orders*` (B7), with the active branch. */
export class HttpOrdersRepository implements OrdersRepository {
  constructor(private readonly api: ApiClient) {}

  list({ status, customerId, from, to, cursor, limit }: OrderQuery): Promise<{ items: OrderSummary[]; nextCursor: string | null }> {
    return this.api.get<{ items: OrderSummary[]; nextCursor: string | null }>('/orders', {
      query: { status, customerId, from, to: nextDay(to), cursor, limit },
    });
  }

  get(id: string): Promise<Order> {
    return this.api.get<Order>(`/orders/${encodeURIComponent(id)}`);
  }

  setStatus(
    id: string,
    to: 'confirmed' | 'ready' | 'cancelled',
    options: { note?: string; deliveryFee?: number } = {},
  ): Promise<Order> {
    return this.api.post<Order>(`/orders/${encodeURIComponent(id)}/status`, { to, ...options });
  }

  update(id: string, edit: OrderEdit): Promise<Order> {
    return this.api.patch<Order>(`/orders/${encodeURIComponent(id)}`, edit);
  }
}
