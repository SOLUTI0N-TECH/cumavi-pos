import { ApiError, type Page } from '@cumavi-pos/api-client';

import { normalizeText } from '@/panel/features/catalog/domain/codes';
import { mockOrdersState, summaryOf } from '@/panel/features/orders/data/mock-orders-repository';
import type { OrderSummary } from '@/panel/features/orders/domain/order';
import { mockSalesState } from '@/panel/features/sales/data/demo-sales';
import type { Sale } from '@/panel/features/sales/domain/sale';
import { mockDelay } from '@/panel/shared/mock-delay';
import {
  type Customer,
  type CustomerInput,
  type CustomerQuery,
  type CustomerSale,
  type CustomersRepository,
  totalsOf,
} from '../domain/customer';
import { DEMO_CUSTOMERS } from './demo-customers';

// Demo customers of a business with the rules of clientes.md §4. Their totals
// come from the demo sales of every branch (CLI-R4).

type StoredCustomer = Omit<Customer, 'totals'> & { deletedAt: string | null };

const states = new Map<string, StoredCustomer[]>();
const DAY = 24 * 60 * 60 * 1000;

function stateOf(businessId: string): StoredCustomer[] {
  let state = states.get(businessId);
  if (!state) {
    const now = Date.now();
    state =
      businessId === 'business-illimani'
        ? DEMO_CUSTOMERS.map((demo) => ({
            id: demo.id,
            name: demo.name,
            phone: demo.phone,
            email: demo.email,
            documentNumber: demo.documentNumber,
            invoiceName: demo.invoiceName,
            address: demo.address,
            note: demo.note,
            source: demo.source,
            createdAt: new Date(now - demo.createdDaysAgo * DAY).toISOString(),
            deletedAt: null,
          }))
        : [];
    states.set(businessId, state);
  }
  return state;
}

export function resetMockCustomers(businessId: string): void {
  states.delete(businessId);
}

const error = (status: number, code: string) => new ApiError({ status, code, message: code });

function saleItem(sale: Sale): CustomerSale {
  const methods = new Map(sale.payments.map((payment) => [payment.paymentMethodId, { name: payment.name, type: payment.type }]));
  return {
    id: sale.id,
    branchId: sale.branchId,
    number: sale.number,
    soldAt: sale.soldAt,
    cashRegisterName: sale.cashRegisterName,
    cashierName: sale.cashierName,
    customerName: sale.customerName,
    status: sale.status,
    total: sale.total,
    refunded: sale.refunded,
    units: sale.lines.reduce((sum, line) => sum + line.quantity, 0),
    methods: [...methods.values()],
  };
}

export class MockCustomersRepository implements CustomersRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(query: CustomerQuery): Promise<Page<Customer>> {
    await this.delay();
    const needle = normalizeText(query.q ?? '');
    const digits = (query.q ?? '').replace(/\D/g, '');
    const matching = this.alive()
      .filter((customer) => {
        if (!needle) return true;
        return (
          normalizeText(customer.name).includes(needle) ||
          (digits.length >= 3 && (customer.phone ?? '').includes(digits)) ||
          normalizeText(customer.documentNumber ?? '').includes(needle) ||
          normalizeText(customer.email ?? '').includes(needle)
        );
      })
      .map((customer) => this.withTotals(customer));
    const sorted = matching.sort((a, b) => {
      if (query.sort === 'name') return a.name.localeCompare(b.name, 'es');
      if (query.sort === 'spent') return b.totals.spent - a.totals.spent || a.name.localeCompare(b.name, 'es');
      // Recent buyers first, then the newest customers.
      return (
        (b.totals.lastPurchaseAt ?? '').localeCompare(a.totals.lastPurchaseAt ?? '') || b.createdAt.localeCompare(a.createdAt)
      );
    });
    const start = (query.page - 1) * query.limit;
    return { items: sorted.slice(start, start + query.limit), total: sorted.length, page: query.page, limit: query.limit };
  }

  async get(id: string): Promise<Customer> {
    await this.delay();
    return this.withTotals(this.find(id));
  }

  async create(id: string, input: CustomerInput): Promise<Customer> {
    await this.delay();
    const state = stateOf(this.businessId);
    const existing = state.find((customer) => customer.id === id);
    // Same id: the API answers the first result (idempotent create).
    if (existing) return this.withTotals(existing);
    this.assert(input);
    const customer: StoredCustomer = { id, ...input, source: 'panel', createdAt: new Date().toISOString(), deletedAt: null };
    state.push(customer);
    return this.withTotals(customer);
  }

  async update(id: string, patch: Partial<CustomerInput>): Promise<Customer> {
    await this.delay();
    const customer = this.find(id);
    this.assert({ ...customer, ...patch }, id);
    Object.assign(customer, patch);
    return this.withTotals(customer);
  }

  async remove(id: string): Promise<void> {
    await this.delay();
    this.find(id).deletedAt = new Date().toISOString();
  }

  async sales(id: string, cursor?: string): Promise<{ items: CustomerSale[]; nextCursor: string | null }> {
    await this.delay();
    this.find(id);
    const sales = this.salesOf(id)
      .sort((a, b) => b.soldAt.localeCompare(a.soldAt))
      .map(saleItem);
    const start = Number(cursor ?? 0) || 0;
    const next = start + 20;
    return { items: sales.slice(start, next), nextCursor: next < sales.length ? String(next) : null };
  }

  async orders(id: string): Promise<OrderSummary[]> {
    await this.delay();
    this.find(id);
    return mockOrdersState(this.businessId)
      .filter((order) => order.customerId === id)
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      .map(summaryOf);
  }

  private alive(): StoredCustomer[] {
    return stateOf(this.businessId).filter((customer) => !customer.deletedAt);
  }

  private find(id: string): StoredCustomer {
    const customer = this.alive().find((candidate) => candidate.id === id);
    if (!customer) throw error(404, 'customerNotFound');
    return customer;
  }

  private salesOf(id: string): Sale[] {
    return mockSalesState(this.businessId).filter((sale) => sale.customerId === id);
  }

  private withTotals(customer: StoredCustomer): Customer {
    const data: Partial<StoredCustomer> = { ...customer };
    delete data.deletedAt;
    return { ...(data as Omit<Customer, 'totals'>), totals: totalsOf(this.salesOf(customer.id)) };
  }

  /** CLI-R1: name of 2+ characters and a phone unique among live customers. */
  private assert(input: CustomerInput, exceptId?: string): void {
    if (input.name.trim().length < 2) throw error(422, 'customerNameTooShort');
    if (input.phone && !/^[67]\d{7}$/.test(input.phone)) throw error(422, 'invalidMobileNumber');
    if (input.phone && this.alive().some((customer) => customer.id !== exceptId && customer.phone === input.phone)) {
      throw error(409, 'customerPhoneTaken');
    }
  }
}
