import type { ApiClient } from '@cumavi-pos/api-client';

import { methodTypeFromApi } from '@/panel/features/payment-methods/data/http-payment-methods-repository';
import {
  summaryOf,
  totalsOf,
  type ReturnQuery,
  type Sale,
  type SaleListItem,
  type SaleQuery,
  type SaleReceipt,
  type SaleReturn,
  type SalesPage,
  type SalesRepository,
  type SalesSummary,
  type SaleStatus,
} from '../domain/sale';

/** The backend's `to` is exclusive: the day after the last one asked. */
function nextDay(date: string | undefined): string | undefined {
  if (!date) return undefined;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

// ---------- the backend's shapes ----------

type ApiSaleStatus = 'completed' | 'cancelled' | 'partiallyReturned' | 'returned';
const statusFromApi = (status: ApiSaleStatus): SaleStatus => (status === 'partiallyReturned' ? 'partially_returned' : status);
const statusToApi = (status: SaleStatus): ApiSaleStatus => (status === 'partially_returned' ? 'partiallyReturned' : status);

interface ApiMethodRef {
  id: string;
  name: string;
  type: string;
  isCash: boolean;
}

export interface ApiReturn {
  id: string;
  saleId: string;
  saleNumber?: number;
  refundMethod: ApiMethodRef;
  amount: number;
  reason: string;
  user: { id: string; name: string };
  createdAt: string;
  lines: { saleLineId: string; productName: string; variantLabel: string | null; quantity: number; amount: number; restock: boolean }[];
}

export interface ApiSale {
  id: string;
  number: number;
  displayNumber: string;
  branchId: string;
  cashRegisterId: string | null;
  cashSessionId: string | null;
  status: ApiSaleStatus;
  soldAt: string;
  cashier: { id: string; name: string };
  customerId: string | null;
  customer: { id: string; name: string; phone?: string | null } | null;
  orderId: string | null;
  itemCount: number;
  subtotal: number;
  discount: number;
  total: number;
  refundedTotal: number;
  note: string | null;
  lines: {
    id: string;
    productId: string;
    variantId: string | null;
    productName: string;
    variantLabel: string | null;
    unitPrice: number;
    quantity: number;
    discountAmount: number;
    lineTotal: number;
    unitCost?: number | null;
    returnedQuantity: number;
  }[];
  payments: { id: string; method: ApiMethodRef; amount: number; tendered: number | null; reference: string | null }[];
  cancellation: { reason: string; cancelledAt: string; cancelledBy: { id: string; name: string } } | null;
  returns: ApiReturn[];
}

const saleNumber = (number: number) => `#${String(number).padStart(4, '0')}`;

export function returnFromApi(entry: ApiReturn, saleDisplayNumber?: string): SaleReturn {
  return {
    id: entry.id,
    saleId: entry.saleId,
    saleNumber: saleDisplayNumber ?? (entry.saleNumber === undefined ? '' : saleNumber(entry.saleNumber)),
    createdAt: entry.createdAt,
    userName: entry.user.name,
    reason: entry.reason,
    refundMethodName: entry.refundMethod.name,
    refundAmount: entry.amount,
    lines: entry.lines.map((line) => ({
      saleLineId: line.saleLineId,
      productName: line.productName,
      variantLabel: line.variantLabel ?? '',
      quantity: line.quantity,
      amount: line.amount,
      restock: line.restock,
    })),
  };
}

export function saleListItemFromApi(sale: ApiSale, registerName: string): SaleListItem {
  return {
    id: sale.id,
    number: sale.displayNumber,
    soldAt: sale.soldAt,
    cashRegisterName: registerName,
    cashierName: sale.cashier.name,
    customerName: sale.customer?.name ?? null,
    status: statusFromApi(sale.status),
    total: sale.total,
    refunded: sale.refundedTotal,
    units: sale.itemCount,
    methods: sale.payments.map((payment) => ({ name: payment.method.name, type: methodTypeFromApi(payment.method.type) })),
  };
}

export function saleFromApi(sale: ApiSale, registerName: string, sessionOpen: boolean): Sale {
  return {
    id: sale.id,
    number: sale.displayNumber,
    branchId: sale.branchId,
    cashRegisterId: sale.cashRegisterId ?? '',
    cashRegisterName: registerName,
    cashSessionId: sale.cashSessionId ?? '',
    cashSessionOpen: sessionOpen,
    soldAt: sale.soldAt,
    cashierName: sale.cashier.name,
    customerId: sale.customerId,
    customerName: sale.customer?.name ?? null,
    customerPhone: sale.customer?.phone ?? null,
    note: sale.note,
    status: statusFromApi(sale.status),
    subtotal: sale.subtotal,
    discount: sale.discount,
    total: sale.total,
    refunded: sale.refundedTotal,
    lines: sale.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      productName: line.productName,
      variantId: line.variantId ?? line.productId,
      variantLabel: line.variantLabel ?? '',
      sku: null,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      discountShare: line.discountAmount,
      total: line.lineTotal,
      returnedQuantity: line.returnedQuantity,
      ...(line.unitCost !== undefined && { unitCost: line.unitCost }),
    })),
    payments: sale.payments.map((payment) => ({
      id: payment.id,
      paymentMethodId: payment.method.id,
      name: payment.method.name,
      type: methodTypeFromApi(payment.method.type),
      isCash: payment.method.isCash,
      amount: payment.amount,
      tendered: payment.tendered,
      reference: payment.reference,
    })),
    returns: sale.returns.map((entry) => returnFromApi(entry, sale.displayNumber)),
    cancelledAt: sale.cancellation?.cancelledAt ?? null,
    cancelledBy: sale.cancellation?.cancelledBy.name ?? null,
    cancelReason: sale.cancellation?.reason ?? null,
    // The backend links the order by id only.
    orderNumber: null,
  };
}

/** Sales of a period walked page by page, for totals the backend does not sum yet (BN17). */
const MAX_PAGES = 20;

/** `/v1/sales*` and `/v1/returns` (B5), with the branch the client carries. */
export class HttpSalesRepository implements SalesRepository {
  private readonly registers = new Map<string, Promise<Map<string, string>>>();

  constructor(private readonly api: ApiClient) {}

  async list({ from, to, paymentMethodId, status, cashRegisterId, number, cursor, limit }: SaleQuery): Promise<SalesPage> {
    const digits = number?.replace(/\D/g, '');
    const query = { from, to: nextDay(to), paymentMethodId, status: status && statusToApi(status), number: digits || undefined };
    const page = await this.api.get<{ items: ApiSale[]; nextCursor: string | null }>('/sales', { query: { ...query, cursor, limit } });
    // No register filter on the backend yet: keep that register's sales.
    const keep = (sale: ApiSale) => !cashRegisterId || sale.cashRegisterId === cashRegisterId;
    const names = await this.registerNames(page.items);
    const all = await this.walk(query);
    return {
      items: page.items.filter(keep).map((sale) => saleListItemFromApi(sale, names.get(sale.cashRegisterId ?? '') ?? '')),
      nextCursor: page.nextCursor,
      totals: totalsOf(all.filter(keep).map((sale) => ({ status: statusFromApi(sale.status), total: sale.total, refunded: sale.refundedTotal }))),
    };
  }

  async get(id: string): Promise<Sale> {
    return this.full(await this.api.get<ApiSale>(`/sales/${encodeURIComponent(id)}`));
  }

  async cancel(id: string, reason: string, idempotencyKey: string): Promise<Sale> {
    return this.full(await this.api.post<ApiSale>(`/sales/${encodeURIComponent(id)}/cancel`, { reason }, { idempotencyKey }));
  }

  async summary(range: { from: string; to: string; previousFrom: string; previousTo: string }): Promise<SalesSummary> {
    const period = async (from: string, to: string) =>
      summaryOf(
        (await this.walk({ from, to: nextDay(to) })).map((sale) => ({
          status: statusFromApi(sale.status),
          total: sale.total,
          refunded: sale.refundedTotal,
        })),
      );
    const [current, previous] = await Promise.all([period(range.from, range.to), period(range.previousFrom, range.previousTo)]);
    return { current, previous };
  }

  async receipt(id: string): Promise<SaleReceipt> {
    const receipt = await this.api.get<{
      business: { name: string; taxId: string | null; city: string; logoUrl: string | null };
      branch: { name: string; address: string | null; phone: string | null };
      sale: ApiSale;
    }>(`/sales/${encodeURIComponent(id)}/receipt`);
    const names = await this.registerNames([receipt.sale]);
    return {
      business: { name: receipt.business.name, taxId: receipt.business.taxId, logoUrl: receipt.business.logoUrl },
      branch: { name: receipt.branch.name, address: receipt.branch.address, city: receipt.business.city, phone: receipt.branch.phone, whatsapp: null },
      sale: saleFromApi(receipt.sale, names.get(receipt.sale.cashRegisterId ?? '') ?? '', false),
    };
  }

  async listReturns({ from, to }: ReturnQuery): Promise<{ items: SaleReturn[]; nextCursor: string | null }> {
    // `/returns` answers the whole range in one list.
    const returns = await this.api.get<ApiReturn[]>('/returns', { query: { from, to: nextDay(to) } });
    return { items: returns.map((entry) => returnFromApi(entry)), nextCursor: null };
  }

  /** List rows of sales the backend returned elsewhere (e.g. a customer's). */
  async listItems(sales: ApiSale[]): Promise<SaleListItem[]> {
    const names = await this.registerNames(sales);
    return sales.map((sale) => saleListItemFromApi(sale, names.get(sale.cashRegisterId ?? '') ?? ''));
  }

  private async full(sale: ApiSale): Promise<Sale> {
    const [names, session] = await Promise.all([
      this.registerNames([sale]),
      sale.cashSessionId
        ? this.api.get<{ status: 'open' | 'closed' }>(`/cash-sessions/${encodeURIComponent(sale.cashSessionId)}`).catch(() => null)
        : Promise.resolve(null),
    ]);
    return saleFromApi(sale, names.get(sale.cashRegisterId ?? '') ?? '', session?.status === 'open');
  }

  private async walk(query: Record<string, string | undefined>): Promise<ApiSale[]> {
    const sales: ApiSale[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const result = await this.api.get<{ items: ApiSale[]; nextCursor: string | null }>('/sales', { query: { ...query, cursor, limit: 100 } });
      sales.push(...result.items);
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    return sales;
  }

  /** Register id → name, from each sale's branch (one call per branch). */
  private async registerNames(sales: ApiSale[]): Promise<Map<string, string>> {
    const names = new Map<string, string>();
    for (const branchId of new Set(sales.map((sale) => sale.branchId))) {
      let registers = this.registers.get(branchId);
      if (!registers) {
        registers = this.api
          .get<{ id: string; name: string }[]>(`/branches/${encodeURIComponent(branchId)}/cash-registers`)
          .then((list) => new Map(list.map((register) => [register.id, register.name])))
          .catch(() => new Map<string, string>());
        this.registers.set(branchId, registers);
      }
      for (const [id, name] of await registers) names.set(id, name);
    }
    return names;
  }
}
