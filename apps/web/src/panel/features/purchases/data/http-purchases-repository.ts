import type { ApiClient, Page } from '@cumavi-pos/api-client';

import type {
  Payable,
  PaymentInput,
  PurchaseOrder,
  PurchaseOrderInput,
  PurchaseOrderSummary,
  PurchaseQuery,
  PurchasesRepository,
  ReceiptInput,
} from '../domain/purchase';
import type { Supplier, SupplierInput, SupplierPatch } from '../domain/supplier';

/** `/v1/suppliers`, `/v1/purchase-orders*` and `/v1/payables` (B9); receipts carry the active branch. */
export class HttpPurchasesRepository implements PurchasesRepository {
  constructor(private readonly api: ApiClient) {}

  listSuppliers(includeInactive: boolean): Promise<Supplier[]> {
    // Proposed BN21: each supplier with `orderCount` and `due`.
    return this.api.get<Supplier[]>('/suppliers', { query: { includeInactive } });
  }

  createSupplier(id: string, input: SupplierInput): Promise<Supplier> {
    return this.api.post<Supplier>('/suppliers', { id, ...input }, { idempotencyKey: id });
  }

  updateSupplier(id: string, patch: SupplierPatch): Promise<Supplier> {
    return this.api.patch<Supplier>(`/suppliers/${encodeURIComponent(id)}`, patch);
  }

  listOrders({ q, status, paymentStatus, supplierId, branchId, from, to, page, limit }: PurchaseQuery): Promise<Page<PurchaseOrderSummary>> {
    return this.api.get<Page<PurchaseOrderSummary>>('/purchase-orders', {
      query: { q, status, paymentStatus, supplierId, branchId, from, to, page, limit },
    });
  }

  getOrder(id: string): Promise<PurchaseOrder> {
    return this.api.get<PurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}`);
  }

  createOrder(input: PurchaseOrderInput, idempotencyKey: string): Promise<PurchaseOrder> {
    return this.api.post<PurchaseOrder>('/purchase-orders', input, { idempotencyKey });
  }

  updateOrder(id: string, input: PurchaseOrderInput): Promise<PurchaseOrder> {
    return this.api.put<PurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}`, input);
  }

  confirmOrder(id: string): Promise<PurchaseOrder> {
    return this.api.post<PurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/confirm`);
  }

  receive(id: string, input: ReceiptInput): Promise<PurchaseOrder> {
    return this.api.post<PurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/receipts`, input, {
      idempotencyKey: input.id,
    });
  }

  cancel(id: string, reason: string): Promise<PurchaseOrder> {
    return this.api.post<PurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/cancel`, { reason });
  }

  pay(id: string, input: PaymentInput): Promise<PurchaseOrder> {
    return this.api.post<PurchaseOrder>(`/purchase-orders/${encodeURIComponent(id)}/payments`, input, {
      idempotencyKey: input.id,
    });
  }

  listPayables(): Promise<Payable[]> {
    return this.api.get<Payable[]>('/payables');
  }
}
