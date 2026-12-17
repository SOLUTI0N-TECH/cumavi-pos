import type { ApiClient } from '@cumavi-pos/api-client';

import { methodTypeFromApi } from '@/panel/features/payment-methods/data/http-payment-methods-repository';
import type { Order, OrderEdit, OrderQuery, OrdersRepository, OrderStatus, OrderSummary } from '../domain/order';

/** The backend's `to` is exclusive: the day after the last one asked. */
function nextDay(date: string | undefined): string | undefined {
  if (!date) return undefined;
  const next = new Date(`${date}T00:00:00Z`);
  next.setUTCDate(next.getUTCDate() + 1);
  return next.toISOString().slice(0, 10);
}

/** An order as `/v1/orders` returns it. */
export interface ApiOrder {
  id: string;
  number: number;
  branchId: string;
  status: OrderStatus;
  fulfillment: Order['fulfillment'];
  source: 'web' | 'whatsappImport';
  customer: { id: string | null; name: string; phone: string; address: string | null; note: string | null };
  paymentMethod: { id: string; name: string; type: string };
  lines: {
    id: string;
    productId: string;
    variantId: string | null;
    productName: string;
    variantLabel: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  saleId: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  history: { from: OrderStatus | null; to: OrderStatus; at: string; byName: string | null; note: string | null }[];
}

export function orderFromApi(order: ApiOrder): Order {
  return {
    id: order.id,
    number: order.number,
    branchId: order.branchId,
    status: order.status,
    fulfillment: order.fulfillment,
    source: order.source === 'whatsappImport' ? 'whatsapp_import' : 'web',
    customer: { name: order.customer.name, phone: order.customer.phone, address: order.customer.address, note: order.customer.note },
    customerId: order.customer.id,
    paymentMethod: { id: order.paymentMethod.id, name: order.paymentMethod.name, type: methodTypeFromApi(order.paymentMethod.type) },
    lines: order.lines.map((line) => ({
      id: line.id,
      productId: line.productId,
      productName: line.productName,
      variantId: line.variantId ?? line.productId,
      variantLabel: line.variantLabel ?? '',
      sku: null,
      imageUrl: null,
      quantity: line.quantity,
      unitPrice: line.unitPrice,
      total: line.lineTotal,
    })),
    subtotal: order.subtotal,
    deliveryFee: order.deliveryFee,
    total: order.total,
    createdAt: order.createdAt,
    updatedAt: order.updatedAt,
    history: (order.history ?? []).map((change) => ({ from: change.from, to: change.to, at: change.at, by: change.byName, note: change.note })),
    saleId: order.saleId,
    // The backend links the sale by id only.
    saleNumber: null,
    cancelReason: order.cancelReason,
  };
}

export function orderSummaryFromApi(order: ApiOrder): OrderSummary {
  const { lines, ...full } = orderFromApi(order);
  const { history, ...rest } = full;
  void history;
  return {
    ...rest,
    units: lines.reduce((sum, line) => sum + line.quantity, 0),
    firstLines: lines.slice(0, 3).map((line) => `${line.quantity} × ${line.productName}${line.variantLabel ? ` (${line.variantLabel})` : ''}`),
  };
}

/** Pages walked to find a customer's orders (the backend cannot filter by customer yet). */
const MAX_PAGES = 10;

/** `/v1/orders*` (B6), with the branch the client carries. */
export class HttpOrdersRepository implements OrdersRepository {
  constructor(private readonly api: ApiClient) {}

  async list({ status, customerId, from, to, cursor, limit }: OrderQuery): Promise<{ items: OrderSummary[]; nextCursor: string | null }> {
    const query = { status: status === 'open' ? 'new,confirmed,ready' : status, from, to: nextDay(to) };
    if (!customerId) {
      const page = await this.api.get<{ items: ApiOrder[]; nextCursor: string | null }>('/orders', { query: { ...query, cursor, limit } });
      return { items: page.items.map(orderSummaryFromApi), nextCursor: page.nextCursor };
    }
    const found: ApiOrder[] = [];
    let next: string | undefined;
    for (let page = 0; page < MAX_PAGES && found.length < limit; page += 1) {
      const result = await this.api.get<{ items: ApiOrder[]; nextCursor: string | null }>('/orders', { query: { ...query, cursor: next, limit: 100 } });
      found.push(...result.items.filter((order) => order.customer.id === customerId));
      if (!result.nextCursor) break;
      next = result.nextCursor;
    }
    return { items: found.slice(0, limit).map(orderSummaryFromApi), nextCursor: null };
  }

  async get(id: string): Promise<Order> {
    return orderFromApi(await this.api.get<ApiOrder>(`/orders/${encodeURIComponent(id)}`));
  }

  async setStatus(
    id: string,
    to: 'confirmed' | 'ready' | 'cancelled',
    options: { note?: string; deliveryFee?: number } = {},
  ): Promise<Order> {
    return orderFromApi(await this.api.post<ApiOrder>(`/orders/${encodeURIComponent(id)}/status`, { to, ...options }));
  }

  async update(id: string, edit: OrderEdit): Promise<Order> {
    // The backend's edit has no note: lines and delivery fee only.
    return orderFromApi(await this.api.patch<ApiOrder>(`/orders/${encodeURIComponent(id)}`, { lines: edit.lines, deliveryFee: edit.deliveryFee }));
  }
}
