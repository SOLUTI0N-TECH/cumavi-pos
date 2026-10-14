import { ApiError, apiFetch } from '@/shared/lib/api';
import type { PaymentMethod } from '@/features/catalog/domain/entities';

import type { Order, OrderStatus } from '../domain/order';
import {
  type NewOrder,
  type OrderRef,
  OrderRejectedError,
  type OrderRepository,
} from '../domain/order-repository';

/** `POST /v1/public/stores/{slug}/orders` → `PlacedOrderDto`. */
interface PlacedOrder {
  id: string;
  number: number;
  publicToken: string;
  status: OrderStatus;
  total: number;
}

/** `GET /v1/public/orders/{token}` → `PublicOrderDto`. */
export interface ApiPublicOrder {
  id: string;
  number: number;
  status: OrderStatus;
  fulfillment: 'pickup' | 'delivery';
  createdAt: string;
  store: { slug: string; name: string; whatsapp: string | null };
  branch: { id: string; name: string; address: string | null };
  paymentMethod: { name: string; type: PaymentMethod };
  lines: Array<{
    productId: string;
    variantId: string | null;
    productName: string;
    variantLabel: string | null;
    unitPrice: number;
    quantity: number;
    lineTotal: number;
  }>;
  subtotal: number;
  deliveryFee: number;
  total: number;
}

const REJECTIONS: Record<string, OrderRejectedError['reason']> = {
  priceChanged: 'priceChanged',
  insufficientStock: 'insufficientStock',
  storeClosed: 'storeClosed',
  productNotFound: 'unavailable',
  storeDisabled: 'unavailable',
  tooManyRequests: 'tooManyOrders',
};

/**
 * Orders sent to the backend: the server checks prices and stock, numbers
 * the order and notifies the store's POS. The status page reads it with the
 * order's public token.
 */
export class HttpOrderRepository implements OrderRepository {
  constructor(private readonly fetcher: typeof fetch = fetch) {}

  async place(order: NewOrder): Promise<Order> {
    const id = crypto.randomUUID();
    const { customer } = order;
    try {
      const placed = await apiFetch<PlacedOrder>(
        `/public/stores/${encodeURIComponent(order.storeSlug)}/orders`,
        {
          method: 'POST',
          body: JSON.stringify({
            id,
            branchId: customer.fulfillment === 'pickup' ? customer.branchId : undefined,
            fulfillment: customer.fulfillment,
            customer: {
              name: customer.name,
              phone: customer.phone,
              address: customer.fulfillment === 'delivery' ? customer.address : undefined,
              note: customer.note || undefined,
            },
            paymentMethodId: customer.paymentMethodId,
            lines: order.lines.map((line) => ({
              productId: line.productId,
              variantId: line.variantId,
              quantity: line.quantity,
              expectedUnitPrice: line.unitPrice,
            })),
          }),
        },
        this.fetcher,
      );
      return {
        ...order,
        id: placed.id,
        number: placed.number,
        createdAt: new Date().toISOString(),
        total: placed.total,
        publicToken: placed.publicToken,
        status: placed.status,
      };
    } catch (error) {
      const reason = error instanceof ApiError ? REJECTIONS[error.code] : undefined;
      if (reason) throw new OrderRejectedError(reason);
      throw error;
    }
  }

  async find(ref: OrderRef): Promise<Order | undefined> {
    if (!ref.token) return undefined;
    try {
      const order = await apiFetch<ApiPublicOrder>(
        `/public/orders/${encodeURIComponent(ref.token)}`,
        {},
        this.fetcher,
      );
      return toOrder(order, ref.token);
    } catch (error) {
      if (error instanceof ApiError && error.status === 404) return undefined;
      throw error;
    }
  }
}

/** The server's view of the order, in the shape the pages already show. */
export function toOrder(api: ApiPublicOrder, token: string): Order {
  return {
    id: api.id,
    number: api.number,
    storeSlug: api.store.slug,
    createdAt: api.createdAt,
    customer: {
      // The status page never exposes the customer's data.
      name: '',
      phone: '',
      fulfillment: api.fulfillment,
      address: api.fulfillment === 'delivery' ? '' : (api.branch.address ?? ''),
      note: '',
      paymentMethod: api.paymentMethod.type,
      paymentMethodId: '',
      branchId: api.branch.id,
    },
    lines: api.lines.map((line) => ({
      productId: line.productId,
      productName: line.productName,
      variantId: line.variantId ?? undefined,
      variantLabel: line.variantLabel ?? undefined,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
    })),
    total: api.total,
    publicToken: token,
    status: api.status,
  };
}

