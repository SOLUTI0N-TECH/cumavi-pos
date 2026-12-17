import type { ApiClient, Page } from '@cumavi-pos/api-client';

import { HttpOrdersRepository } from '@/panel/features/orders/data/http-orders-repository';
import type { OrderSummary } from '@/panel/features/orders/domain/order';
import { HttpSalesRepository, type ApiSale } from '@/panel/features/sales/data/http-sales-repository';
import type { Customer, CustomerInput, CustomerQuery, CustomerSale, CustomerSource, CustomersRepository } from '../domain/customer';

/** A customer as `/v1/customers` returns it: the document comes as `docType` + `docNumber`. */
interface ApiCustomer {
  id: string;
  name: string;
  phone: string | null;
  email: string | null;
  docType: 'ci' | 'nit' | null;
  docNumber: string | null;
  invoiceName: string | null;
  address: string | null;
  note: string | null;
  source: 'pos' | 'panel' | 'onlineOrder';
  totals: Customer['totals'];
  createdAt: string;
}

export function customerFromApi(customer: ApiCustomer): Customer {
  return {
    id: customer.id,
    name: customer.name,
    phone: customer.phone,
    email: customer.email,
    documentNumber: customer.docNumber,
    invoiceName: customer.invoiceName,
    address: customer.address,
    note: customer.note,
    source: (customer.source === 'onlineOrder' ? 'online_order' : customer.source) as CustomerSource,
    createdAt: customer.createdAt,
    totals: customer.totals,
  };
}

/** The body the backend accepts: `documentNumber` is its `docNumber`. */
export function customerBody(input: Partial<CustomerInput>) {
  const { documentNumber, ...rest } = input;
  return { ...rest, ...(documentNumber !== undefined && { docNumber: documentNumber }) };
}

/** `/v1/customers*` (B7). */
export class HttpCustomersRepository implements CustomersRepository {
  private readonly salesRepository: HttpSalesRepository;
  private readonly ordersRepository: HttpOrdersRepository;

  constructor(private readonly api: ApiClient) {
    this.salesRepository = new HttpSalesRepository(api);
    this.ordersRepository = new HttpOrdersRepository(api);
  }

  async list({ q, page, limit }: CustomerQuery): Promise<Page<Customer>> {
    // The backend sorts by itself (no `sort` yet).
    const result = await this.api.get<Page<ApiCustomer>>('/customers', { query: { q, page, limit } });
    return { ...result, items: result.items.map(customerFromApi) };
  }

  async get(id: string): Promise<Customer> {
    return customerFromApi(await this.api.get<ApiCustomer>(`/customers/${encodeURIComponent(id)}`));
  }

  async create(id: string, input: CustomerInput): Promise<Customer> {
    return customerFromApi(await this.api.post<ApiCustomer>('/customers', { id, ...customerBody(input) }, { idempotencyKey: id }));
  }

  async update(id: string, patch: Partial<CustomerInput>): Promise<Customer> {
    return customerFromApi(await this.api.patch<ApiCustomer>(`/customers/${encodeURIComponent(id)}`, customerBody(patch)));
  }

  async remove(id: string): Promise<void> {
    await this.api.delete(`/customers/${encodeURIComponent(id)}`);
  }

  async sales(id: string, cursor?: string): Promise<{ items: CustomerSale[]; nextCursor: string | null }> {
    const page = await this.api.get<{ items: ApiSale[]; nextCursor: string | null }>(`/customers/${encodeURIComponent(id)}/sales`, {
      query: { cursor },
    });
    const items = await this.salesRepository.listItems(page.items);
    return { items: items.map((item, index) => ({ ...item, branchId: page.items[index]!.branchId })), nextCursor: page.nextCursor };
  }

  async orders(id: string): Promise<OrderSummary[]> {
    return (await this.ordersRepository.list({ customerId: id, limit: 50 })).items;
  }
}
