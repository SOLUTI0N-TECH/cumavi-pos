import { centsToNumber, toCents } from '../common/money/money';
import { formatDocumentNumber } from '../common/sequences/document-sequence.service';
import { nationalNumber } from '../common/text/text';
import {
  type ApiPaymentMethodType,
  toApiPaymentMethodType,
} from '../payments/payment-method.constants';
import type { Order, OrderStatus } from './entities/order.entity';

const bs = (value: string) => centsToNumber(toCents(value));

export interface OrderLineDto {
  id: string;
  position: number;
  productId: string;
  /** Null en productos simples. */
  variantId: string | null;
  productName: string;
  variantLabel: string | null;
  unitPrice: number;
  quantity: number;
  lineTotal: number;
}

export interface OrderDto {
  id: string;
  number: number;
  displayNumber: string;
  branchId: string;
  status: OrderStatus;
  fulfillment: 'pickup' | 'delivery';
  customer: {
    id: string | null;
    name: string;
    /** Número nacional (8 dígitos). */
    phone: string;
    address: string | null;
    note: string | null;
  };
  paymentMethod: { id: string; name: string; type: ApiPaymentMethodType };
  lines: OrderLineDto[];
  subtotal: number;
  deliveryFee: number;
  total: number;
  publicToken: string;
  source: 'web';
  saleId: string | null;
  cancelReason: string | null;
  createdAt: string;
  updatedAt: string;
  history: Array<{
    from: OrderStatus | null;
    to: OrderStatus;
    at: string;
    byName: string | null;
    note: string | null;
    isEdit: boolean;
  }>;
}

/** Estado para el cliente sin cuenta (`/pedido/<token>`): sin datos internos. */
export interface PublicOrderDto {
  id: string;
  number: number;
  displayNumber: string;
  status: OrderStatus;
  fulfillment: 'pickup' | 'delivery';
  createdAt: string;
  store: { slug: string; name: string; whatsapp: string | null };
  branch: { id: string; name: string; address: string | null };
  paymentMethod: { name: string; type: ApiPaymentMethodType };
  lines: Array<Omit<OrderLineDto, 'id' | 'position'>>;
  subtotal: number;
  deliveryFee: number;
  total: number;
  history: Array<{ status: OrderStatus; at: string }>;
}

/** Pedido con `lines` e `history` cargadas. */
export function toOrderDto(order: Order): OrderDto {
  const lines = [...order.lines].sort((a, b) => a.position - b.position);
  return {
    id: order.id,
    number: order.number,
    displayNumber: formatDocumentNumber('order', order.number),
    branchId: order.branch_id,
    status: order.status,
    fulfillment: order.fulfillment,
    customer: {
      id: order.customer_id,
      name: order.customer_name,
      phone: nationalNumber(order.customer_phone_e164),
      address: order.delivery_address,
      note: order.customer_note,
    },
    paymentMethod: {
      id: order.payment_method_id,
      name: order.payment_method_name,
      type: toApiPaymentMethodType(order.payment_method_type),
    },
    lines: lines.map((line) => ({
      id: line.id,
      position: line.position,
      productId: line.product_id,
      variantId: line.variant_label ? line.variant_id : null,
      productName: line.product_name,
      variantLabel: line.variant_label,
      unitPrice: bs(line.unit_price),
      quantity: line.quantity,
      lineTotal: bs(line.line_total),
    })),
    subtotal: bs(order.subtotal),
    deliveryFee: bs(order.delivery_fee),
    total: bs(order.total),
    publicToken: order.public_token,
    source: order.source,
    saleId: order.sale_id,
    cancelReason: order.cancel_reason,
    createdAt: order.created_at.toISOString(),
    updatedAt: order.updated_at.toISOString(),
    history: [...(order.history ?? [])]
      .sort((a, b) => a.created_at.getTime() - b.created_at.getTime())
      .map((change) => ({
        from: change.from_status,
        to: change.to_status,
        at: change.created_at.toISOString(),
        byName: change.user_name,
        note: change.note,
        isEdit: change.is_edit,
      })),
  };
}

export function toPublicOrderDto(
  order: Order,
  store: { slug: string; name: string; whatsapp: string | null },
): PublicOrderDto {
  const dto = toOrderDto(order);
  return {
    id: dto.id,
    number: dto.number,
    displayNumber: dto.displayNumber,
    status: dto.status,
    fulfillment: dto.fulfillment,
    createdAt: dto.createdAt,
    store,
    branch: {
      id: order.branch.id,
      name: order.branch.name,
      address: order.branch.address,
    },
    paymentMethod: {
      name: dto.paymentMethod.name,
      type: dto.paymentMethod.type,
    },
    lines: dto.lines.map((line) => ({
      productId: line.productId,
      variantId: line.variantId,
      productName: line.productName,
      variantLabel: line.variantLabel,
      unitPrice: line.unitPrice,
      quantity: line.quantity,
      lineTotal: line.lineTotal,
    })),
    subtotal: dto.subtotal,
    deliveryFee: dto.deliveryFee,
    total: dto.total,
    history: dto.history
      .filter((change) => !change.isEdit)
      .map((change) => ({ status: change.to, at: change.at })),
  };
}
