import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type {
  Payable,
  PaymentInput,
  PurchaseOrder,
  PurchaseOrderInput,
  PurchaseOrderSummary,
  PurchasePaymentStatus,
  PurchaseQuery,
  PurchasesRepository,
  PurchaseStatus,
  ReceiptInput,
} from '../domain/purchase';
import type { Supplier, SupplierInput, SupplierPatch } from '../domain/supplier';

// ---------- the backend's shapes ----------

interface ApiSupplier {
  id: string;
  name: string;
  nit: string | null;
  contactName: string | null;
  phone: string | null;
  email: string | null;
  address: string | null;
  note: string | null;
  isActive: boolean;
  createdAt: string;
}

type ApiPurchaseStatus = 'draft' | 'confirmed' | 'partiallyReceived' | 'received' | 'cancelled';
const statusFromApi = (status: ApiPurchaseStatus): PurchaseStatus => (status === 'partiallyReceived' ? 'partially_received' : status);
const statusToApi = (status: PurchaseStatus): ApiPurchaseStatus => (status === 'partially_received' ? 'partiallyReceived' : status);

interface ApiPurchaseSummary {
  id: string;
  displayNumber: string;
  status: ApiPurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  closedWithPending: boolean;
  branch: { id: string; name: string };
  supplier: { id: string; name: string; phone: string | null };
  expectedDate: string | null;
  dueDate: string | null;
  total: number;
  paidAmount: number;
  /** What is owed: the received amount when closed with pending units. */
  amountDue: number;
  balance: number;
  unitsOrdered: number;
  unitsReceived: number;
  createdAt: string;
}

interface ApiPurchaseOrder extends ApiPurchaseSummary {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  note: string | null;
  cancelReason: string | null;
  createdBy: { id: string; name: string };
  confirmedAt: string | null;
  cancelledAt: string | null;
  lines: {
    id: string;
    productId: string;
    variantId: string;
    productName: string;
    variantLabel: string | null;
    quantityOrdered: number;
    quantityReceived: number;
    unitCost: number;
    discountAmount: number;
  }[];
  receipts: { id: string; receivedAt: string; receivedBy: { name: string }; note: string | null; lines: { orderLineId: string; quantity: number }[] }[];
  payments: {
    id: string;
    paidAt: string;
    amount: number;
    method: { id: string; name: string };
    reference: string | null;
    paidBy: { name: string };
  }[];
}

interface ApiPayables {
  orders: (ApiPurchaseSummary & { overdue: boolean })[];
}

export function supplierFromApi(supplier: ApiSupplier, stats?: { orderCount: number; due: number }): Supplier {
  return {
    id: supplier.id,
    name: supplier.name,
    taxId: supplier.nit,
    contactName: supplier.contactName,
    phone: supplier.phone,
    email: supplier.email,
    address: supplier.address,
    note: supplier.note,
    isActive: supplier.isActive,
    createdAt: supplier.createdAt,
    orderCount: stats?.orderCount ?? 0,
    due: stats?.due ?? 0,
  };
}

/** The backend calls the tax id `nit`. */
function supplierBody({ taxId, ...rest }: SupplierPatch) {
  return { ...rest, ...(taxId !== undefined && { nit: taxId }) };
}

export function purchaseSummaryFromApi(order: ApiPurchaseSummary): PurchaseOrderSummary {
  return {
    id: order.id,
    number: order.displayNumber,
    status: statusFromApi(order.status),
    paymentStatus: order.paymentStatus,
    supplierId: order.supplier.id,
    supplierName: order.supplier.name,
    branchId: order.branch.id,
    total: order.total,
    paid: order.paidAmount,
    units: order.unitsOrdered,
    unitsReceived: order.unitsReceived,
    expectedDate: order.expectedDate,
    dueDate: order.dueDate,
    createdAt: order.createdAt,
  };
}

export function purchaseFromApi(order: ApiPurchaseOrder): PurchaseOrder {
  const lastReceipt = order.receipts.at(-1);
  const closed = order.status === 'received' || order.status === 'cancelled' || order.closedWithPending;
  return {
    id: order.id,
    number: order.displayNumber,
    status: statusFromApi(order.status),
    paymentStatus: order.paymentStatus,
    supplierId: order.supplier.id,
    supplierName: order.supplier.name,
    supplierPhone: order.supplier.phone,
    branchId: order.branch.id,
    // A simple product's line comes with its hidden default variant: the
    // panel keys it by the product, like the stock rows.
    lines: order.lines.map((line) => ({
      id: line.id,
      variantId: line.variantLabel === null ? line.productId : line.variantId,
      productId: line.productId,
      productName: line.productName,
      variantLabel: line.variantLabel ?? '',
      sku: null,
      quantity: line.quantityOrdered,
      unitCost: line.unitCost,
      discount: line.discountAmount,
      quantityReceived: line.quantityReceived,
    })),
    subtotal: order.subtotal,
    discount: order.discountAmount,
    tax: order.taxAmount,
    total: order.total,
    paid: order.paidAmount,
    expectedDate: order.expectedDate,
    dueDate: order.dueDate,
    note: order.note,
    closedWithPending: order.closedWithPending,
    cancelReason: order.cancelReason,
    createdBy: order.createdBy.name,
    createdAt: order.createdAt,
    confirmedAt: order.confirmedAt,
    // The backend does not say who confirmed or closed an order yet.
    confirmedBy: null,
    closedAt: order.cancelledAt ?? (closed ? (lastReceipt?.receivedAt ?? null) : null),
    closedBy: order.status === 'cancelled' ? null : closed ? (lastReceipt?.receivedBy.name ?? null) : null,
    receipts: order.receipts.map((receipt) => ({
      id: receipt.id,
      lines: receipt.lines.map(({ orderLineId, quantity }) => ({ orderLineId, quantity })),
      note: receipt.note,
      userName: receipt.receivedBy.name,
      createdAt: receipt.receivedAt,
    })),
    payments: order.payments.map((payment) => ({
      id: payment.id,
      paymentMethodId: payment.method.id,
      methodName: payment.method.name,
      amount: payment.amount,
      reference: payment.reference,
      cashSessionId: null,
      cashRegisterName: null,
      userName: payment.paidBy.name,
      createdAt: payment.paidAt,
    })),
  };
}

/** The order body: amounts as the backend names them, lines without the client id. */
export function purchaseBody(input: PurchaseOrderInput) {
  return {
    supplierId: input.supplierId,
    branchId: input.branchId,
    expectedDate: input.expectedDate,
    dueDate: input.dueDate,
    note: input.note,
    discountAmount: input.discount,
    taxAmount: input.tax,
    lines: input.lines.map((line) => ({
      productId: line.productId,
      ...(line.variantId !== line.productId && { variantId: line.variantId }),
      quantity: line.quantity,
      unitCost: line.unitCost,
      discountAmount: line.discount,
    })),
  };
}

/** Pages walked where the backend pages by cursor and the panel by number. */
const MAX_PAGES = 10;

/** `/v1/suppliers`, `/v1/purchase-orders*` and `/v1/payables` (B9). */
export class HttpPurchasesRepository implements PurchasesRepository {
  constructor(private readonly api: ApiClient) {}

  async listSuppliers(includeInactive: boolean): Promise<Supplier[]> {
    const suppliers: ApiSupplier[] = [];
    for (let page = 1; page <= MAX_PAGES; page += 1) {
      const result = await this.api.get<Page<ApiSupplier>>('/suppliers', { query: { includeInactive, page, limit: 100 } });
      suppliers.push(...result.items);
      if (page * result.limit >= result.total) break;
    }
    // Orders and debt per supplier are not in the list yet (BN21).
    const [orders, payables] = await Promise.all([this.allOrders({}), this.api.get<ApiPayables>('/payables')]);
    const stats = new Map<string, { orderCount: number; due: number }>();
    const entry = (id: string) => stats.get(id) ?? stats.set(id, { orderCount: 0, due: 0 }).get(id)!;
    for (const order of orders) if (order.status !== 'cancelled') entry(order.supplier.id).orderCount += 1;
    for (const order of payables.orders) entry(order.supplier.id).due = Math.round((entry(order.supplier.id).due + order.balance) * 100) / 100;
    return suppliers.map((supplier) => supplierFromApi(supplier, stats.get(supplier.id)));
  }

  async createSupplier(id: string, input: SupplierInput): Promise<Supplier> {
    return supplierFromApi(await this.api.post<ApiSupplier>('/suppliers', { id, ...supplierBody(input) }, { idempotencyKey: id }));
  }

  async updateSupplier(id: string, patch: SupplierPatch): Promise<Supplier> {
    return supplierFromApi(await this.api.patch<ApiSupplier>(`/suppliers/${encodeURIComponent(id)}`, supplierBody(patch)));
  }

  async listOrders({ q, status, paymentStatus, supplierId, branchId, from, to, page, limit }: PurchaseQuery): Promise<Page<PurchaseOrderSummary>> {
    let orders = await this.allOrders({ status: status && statusToApi(status), paymentStatus, supplierId, branchId, from, to });
    const text = q?.trim().toLowerCase();
    if (text) orders = orders.filter((order) => `${order.displayNumber} ${order.supplier.name}`.toLowerCase().includes(text));
    return {
      items: orders.slice((page - 1) * limit, page * limit).map(purchaseSummaryFromApi),
      total: orders.length,
      page,
      limit,
    };
  }

  async getOrder(id: string): Promise<PurchaseOrder> {
    return purchaseFromApi(await this.api.get<ApiPurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}`));
  }

  async createOrder(input: PurchaseOrderInput, idempotencyKey: string): Promise<PurchaseOrder> {
    return purchaseFromApi(
      await this.api.post<ApiPurchaseOrder>('/purchase-orders', { id: idempotencyKey, ...purchaseBody(input) }, { idempotencyKey }),
    );
  }

  async updateOrder(id: string, input: PurchaseOrderInput): Promise<PurchaseOrder> {
    return purchaseFromApi(await this.api.put<ApiPurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}`, purchaseBody(input)));
  }

  async confirmOrder(id: string): Promise<PurchaseOrder> {
    return purchaseFromApi(await this.api.post<ApiPurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/confirm`));
  }

  async receive(id: string, input: ReceiptInput): Promise<PurchaseOrder> {
    return purchaseFromApi(
      await this.api.post<ApiPurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/receipts`, input, { idempotencyKey: input.id }),
    );
  }

  async cancel(id: string, reason: string): Promise<PurchaseOrder> {
    return purchaseFromApi(await this.api.post<ApiPurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/cancel`, { reason }));
  }

  async pay(id: string, input: PaymentInput): Promise<PurchaseOrder> {
    return purchaseFromApi(
      await this.api.post<ApiPurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/payments`, input, { idempotencyKey: input.id }),
    );
  }

  /** What is owed, grouped by supplier; the next due date first. */
  async listPayables(): Promise<Payable[]> {
    const { orders } = await this.api.get<ApiPayables>('/payables');
    const bySupplier = new Map<string, Payable>();
    for (const order of orders) {
      const payable = bySupplier.get(order.supplier.id) ?? {
        supplierId: order.supplier.id,
        supplierName: order.supplier.name,
        supplierPhone: order.supplier.phone,
        due: 0,
        overdue: 0,
        nextDueDate: null,
        orders: [],
      };
      payable.due = Math.round((payable.due + order.balance) * 100) / 100;
      if (order.overdue) payable.overdue = Math.round((payable.overdue + order.balance) * 100) / 100;
      if (order.dueDate && (!payable.nextDueDate || order.dueDate < payable.nextDueDate)) payable.nextDueDate = order.dueDate;
      payable.orders.push({
        id: order.id,
        number: order.displayNumber,
        branchId: order.branch.id,
        total: order.amountDue,
        paid: order.paidAmount,
        due: order.balance,
        dueDate: order.dueDate,
      });
      bySupplier.set(order.supplier.id, payable);
    }
    return [...bySupplier.values()].sort((a, b) => b.due - a.due);
  }

  private async allOrders(query: Record<string, string | undefined>): Promise<ApiPurchaseSummary[]> {
    const orders: ApiPurchaseSummary[] = [];
    let cursor: string | undefined;
    for (let page = 0; page < MAX_PAGES; page += 1) {
      const result = await this.api.get<{ items: ApiPurchaseSummary[]; nextCursor: string | null }>('/purchase-orders', {
        query: { ...query, cursor, limit: 100 },
      });
      orders.push(...result.items);
      if (!result.nextCursor) break;
      cursor = result.nextCursor;
    }
    return orders;
  }
}
