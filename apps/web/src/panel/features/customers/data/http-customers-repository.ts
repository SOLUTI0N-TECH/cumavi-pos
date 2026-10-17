import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type { OrderSummary } from '@/panel/features/orders/domain/order';
import type { Customer, CustomerInput, CustomerQuery, CustomerSale, CustomersRepository } from '../domain/customer';

/** `/v1/customers*` (B6). Customers belong to the business, not to a branch. */
export class HttpCustomersRepository implements CustomersRepository {
  constructor(private readonly api: ApiClient) {}

  list({ q, sort, page, limit }: CustomerQuery): Promise<Page<Customer>> {
    return this.api.get<Page<Customer>>('/customers', { query: { q, sort, page, limit } });
  }

  get(id: string): Promise<Customer> {
    return this.api.get<Customer>(`/customers/${encodeURIComponent(id)}`);
  }

  create(id: string, input: CustomerInput): Promise<Customer> {
    return this.api.post<Customer>('/customers', { id, ...input }, { idempotencyKey: id });
  }

  update(id: string, patch: Partial<CustomerInput>): Promise<Customer> {
    return this.api.patch<Customer>(`/customers/${encodeURIComponent(id)}`, patch);
  }

  async remove(id: string): Promise<void> {
    await this.api.delete(`/customers/${encodeURIComponent(id)}`);
  }

  sales(id: string, cursor?: string): Promise<{ items: CustomerSale[]; nextCursor: string | null }> {
    return this.api.get<{ items: CustomerSale[]; nextCursor: string | null }>(
      `/customers/${encodeURIComponent(id)}/sales`,
      { query: { cursor } },
    );
  }

  orders(id: string): Promise<OrderSummary[]> {
    return this.api.get<OrderSummary[]>(`/customers/${encodeURIComponent(id)}/orders`);
  }
}
