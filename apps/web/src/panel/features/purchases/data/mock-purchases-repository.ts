import { ApiError, type Page } from '@cumavi-pos/api-client';

import { mockCashOut } from '@/panel/features/cash/data/mock-cash-repository';
import { normalizeText } from '@/panel/features/catalog/domain/codes';
import { mockReceivePurchase, mockVariantInfo } from '@/panel/features/inventory/data/mock-inventory-repository';
import { mockPaymentMethods } from '@/panel/features/payment-methods/data/mock-payment-methods-repository';
import { mockBusinessSettings } from '@/panel/features/settings/data/mock-settings-repository';
import { boliviaDate, boliviaToday } from '@/panel/shared/dates';
import { mockDelay } from '@/panel/shared/mock-delay';
import {
  balanceOf,
  cancelOutcome,
  cancelProblem,
  effectiveUnitCosts,
  nextCost,
  orderActions,
  orderTotals,
  type Payable,
  payablesOf,
  type PaymentInput,
  paymentStatusOf,
  pendingOf,
  type PurchaseOrder,
  type PurchaseOrderInput,
  type PurchaseOrderSummary,
  type PurchaseQuery,
  type PurchasesRepository,
  type ReceiptInput,
  receivedTotal,
  statusAfterReceipt,
  summaryOf,
} from '../domain/purchase';
import { type Supplier, type SupplierInput, supplierNameTaken, type SupplierPatch } from '../domain/supplier';
import { mockPurchasesState, type StoredSupplier } from './demo-purchases';

// Demo purchases in memory, with the rules and error codes of
// docs/modulos/compras.md §4: receipts add stock through the inventory demo,
// cash payments come out of an open register of the cash demo.

let counter = 0;

const error = (status: number, code: string, details?: Record<string, unknown>) =>
  new ApiError({ status, code, message: code, details });

const cents = (amount: number) => Math.round(amount * 100);
const twoDecimals = (amount: number) => Number.isFinite(amount) && Math.abs(cents(amount) - amount * 100) < 1e-6;

const copy = (order: PurchaseOrder): PurchaseOrder => structuredClone(order);

export class MockPurchasesRepository implements PurchasesRepository {
  constructor(
    private readonly businessId: string,
    private readonly branchId: string | null,
    private readonly userName: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async listSuppliers(includeInactive: boolean): Promise<Supplier[]> {
    await this.delay();
    return this.state()
      .suppliers.filter((supplier) => includeInactive || supplier.isActive)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
      .map((supplier) => this.withTotals(supplier));
  }

  async createSupplier(id: string, input: SupplierInput): Promise<Supplier> {
    await this.delay();
    const state = this.state();
    const existing = state.suppliers.find((supplier) => supplier.id === id);
    if (existing) return this.withTotals(existing);
    this.assertName(input.name);
    const created: StoredSupplier = { ...input, name: input.name.trim(), id, isActive: true, createdAt: new Date().toISOString() };
    state.suppliers.push(created);
    return this.withTotals(created);
  }

  async updateSupplier(id: string, patch: SupplierPatch): Promise<Supplier> {
    await this.delay();
    const supplier = this.findSupplier(id);
    if (patch.name !== undefined) this.assertName(patch.name, id);
    Object.assign(supplier, patch, patch.name !== undefined ? { name: patch.name.trim() } : {});
    // Open orders keep the copied name and phone up to date.
    for (const order of this.state().orders.filter((candidate) => candidate.supplierId === id)) {
      order.supplierName = supplier.name;
      order.supplierPhone = supplier.phone;
    }
    return this.withTotals(supplier);
  }

  async listOrders(query: PurchaseQuery): Promise<Page<PurchaseOrderSummary>> {
    await this.delay();
    const needle = normalizeText(query.q ?? '').replace(/^oc-?0*/, '');
    const matching = this.state()
      .orders.filter((order) => !query.status || order.status === query.status)
      .filter((order) => !query.paymentStatus || (order.status !== 'draft' && order.status !== 'cancelled' && order.paymentStatus === query.paymentStatus))
      .filter((order) => !query.supplierId || order.supplierId === query.supplierId)
      .filter((order) => !query.branchId || order.branchId === query.branchId)
      .filter((order) => !query.from || boliviaDate(order.createdAt) >= query.from)
      .filter((order) => !query.to || boliviaDate(order.createdAt) <= query.to)
      .filter(
        (order) =>
          !needle ||
          order.number.replace(/^OC-0*/, '').includes(needle) ||
          normalizeText(order.supplierName).includes(needle),
      )
      .sort((a, b) => b.createdAt.localeCompare(a.createdAt) || b.number.localeCompare(a.number))
      .map(summaryOf);
    const start = (query.page - 1) * query.limit;
    return { items: matching.slice(start, start + query.limit), total: matching.length, page: query.page, limit: query.limit };
  }

  async getOrder(id: string): Promise<PurchaseOrder> {
    await this.delay();
    return copy(this.findOrder(id));
  }

  async createOrder(input: PurchaseOrderInput, idempotencyKey: string): Promise<PurchaseOrder> {
    await this.delay();
    const state = this.state();
    const replay = state.replies.get(idempotencyKey);
    if (replay) return copy(replay as PurchaseOrder);
    const created: PurchaseOrder = {
      id: `purchase-${(counter += 1)}`,
      number: `OC-${String(state.orders.length + 1).padStart(4, '0')}`,
      status: 'draft',
      paymentStatus: 'unpaid',
      paid: 0,
      closedWithPending: false,
      cancelReason: null,
      createdBy: this.userName,
      createdAt: new Date().toISOString(),
      confirmedAt: null,
      confirmedBy: null,
      closedAt: null,
      closedBy: null,
      receipts: [],
      payments: [],
      ...this.fromInput(input),
    };
    state.orders.push(created);
    state.replies.set(idempotencyKey, copy(created));
    return copy(created);
  }

  async updateOrder(id: string, input: PurchaseOrderInput): Promise<PurchaseOrder> {
    await this.delay();
    const order = this.findOrder(id);
    // COM-R1: lines and totals freeze at confirmation.
    if (order.status !== 'draft') throw error(409, 'invalidPurchaseTransition');
    Object.assign(order, this.fromInput(input));
    return copy(order);
  }

  async confirmOrder(id: string): Promise<PurchaseOrder> {
    await this.delay();
    const order = this.findOrder(id);
    if (order.status !== 'draft') throw error(409, 'invalidPurchaseTransition');
    if (!this.findSupplier(order.supplierId).isActive) throw error(409, 'supplierInactive');
    order.status = 'confirmed';
    order.confirmedAt = new Date().toISOString();
    order.confirmedBy = this.userName;
    return copy(order);
  }

  async receive(id: string, input: ReceiptInput): Promise<PurchaseOrder> {
    await this.delay();
    const order = this.findOrder(id);
    if (order.receipts.some((receipt) => receipt.id === input.id)) return copy(order);
    // COM-R3: confirmed or partially received orders, in their destination branch.
    if (!orderActions(order).receive) throw error(409, 'invalidPurchaseTransition');
    if (this.branchId !== order.branchId) throw error(403, 'branchForbidden');
    const quantities = new Map<string, number>();
    for (const line of input.lines) {
      const orderLine = order.lines.find((candidate) => candidate.id === line.orderLineId);
      if (!orderLine || !Number.isInteger(line.quantity) || line.quantity < 0) throw error(422, 'invalidStockQuantity');
      if (line.quantity > pendingOf(orderLine)) {
        throw error(409, 'receiveQuantityExceeded', { orderLineId: orderLine.id, pending: pendingOf(orderLine) });
      }
      quantities.set(orderLine.id, (quantities.get(orderLine.id) ?? 0) + line.quantity);
    }
    const lines = [...quantities].filter(([, quantity]) => quantity > 0);
    if (lines.length === 0) throw error(422, 'emptyGoodsReceipt');

    const costs = effectiveUnitCosts(order);
    const mode = mockBusinessSettings(this.businessId).costUpdateMode;
    mockReceivePurchase(
      this.businessId,
      {
        branchId: order.branchId,
        userName: this.userName,
        sourceId: order.id,
        sourceNumber: order.number,
        note: input.note?.trim() || null,
        lines: lines.map(([lineId, quantity]) => ({
          variantId: order.lines.find((line) => line.id === lineId)!.variantId,
          quantity,
          unitCost: costs.get(lineId) ?? 0,
        })),
      },
      (current, incoming) => nextCost(mode, current, incoming),
    );
    for (const line of order.lines) line.quantityReceived += quantities.get(line.id) ?? 0;
    const createdAt = new Date().toISOString();
    order.receipts.push({
      id: input.id,
      lines: lines.map(([orderLineId, quantity]) => ({ orderLineId, quantity })),
      note: input.note?.trim() || null,
      userName: this.userName,
      createdAt,
    });
    order.status = statusAfterReceipt(order.lines);
    if (order.status === 'received') {
      order.closedAt = createdAt;
      order.closedBy = this.userName;
    }
    return copy(order);
  }

  async cancel(id: string, reason: string): Promise<PurchaseOrder> {
    await this.delay();
    const order = this.findOrder(id);
    if (!orderActions(order).cancel) throw error(409, 'invalidPurchaseTransition');
    if (!reason.trim()) throw error(422, 'reasonRequired');
    const problem = cancelProblem(order);
    if (problem) throw error(409, problem, { received: receivedTotal(order), paid: order.paid });
    const now = new Date().toISOString();
    if (cancelOutcome(order) === 'close') {
      // COM-R6: what arrived stays; the order owes only what was received.
      order.total = receivedTotal(order);
      order.status = 'received';
      order.closedWithPending = true;
      order.paymentStatus = paymentStatusOf(order.total, order.paid);
    } else {
      order.status = 'cancelled';
    }
    order.cancelReason = reason.trim();
    order.closedAt = now;
    order.closedBy = this.userName;
    return copy(order);
  }

  async pay(id: string, input: PaymentInput): Promise<PurchaseOrder> {
    await this.delay();
    const order = this.findOrder(id);
    if (order.payments.some((payment) => payment.id === input.id)) return copy(order);
    if (!orderActions(order).pay) {
      throw error(409, order.status === 'draft' || order.status === 'cancelled' ? 'invalidPurchaseTransition' : 'paymentExceedsDue');
    }
    const method = mockPaymentMethods(this.businessId).find((candidate) => candidate.id === input.paymentMethodId);
    if (!method || !method.isActive) throw error(404, 'paymentMethodNotFound');
    if (!(input.amount > 0) || !twoDecimals(input.amount)) throw error(422, 'invalidAmount');
    // COM-R7: never more than the balance.
    if (cents(input.amount) > cents(balanceOf(order))) throw error(409, 'paymentExceedsDue', { due: balanceOf(order) });
    if (method.requiresReference && !input.reference?.trim()) throw error(422, 'paymentReferenceRequired');
    let cashRegisterName: string | null = null;
    if (input.fromCashSessionId) {
      if (!method.isCash) throw error(422, 'validationFailed');
      // COM-R8: the cash leaves an open register of the business.
      cashRegisterName = mockCashOut(this.businessId, input.fromCashSessionId, {
        amount: input.amount,
        description: `Pago a ${order.supplierName} · ${order.number}`,
        userName: this.userName,
      }).cashRegisterName;
    }
    order.payments.push({
      id: input.id,
      paymentMethodId: method.id,
      methodName: method.name,
      amount: input.amount,
      reference: input.reference?.trim() || null,
      cashSessionId: input.fromCashSessionId ?? null,
      cashRegisterName,
      userName: this.userName,
      createdAt: new Date().toISOString(),
    });
    order.paid = (cents(order.paid) + cents(input.amount)) / 100;
    order.paymentStatus = paymentStatusOf(order.total, order.paid);
    return copy(order);
  }

  async listPayables(): Promise<Payable[]> {
    await this.delay();
    return payablesOf(this.state().orders, boliviaToday());
  }

  private state() {
    return mockPurchasesState(this.businessId);
  }

  private findSupplier(id: string): StoredSupplier {
    const supplier = this.state().suppliers.find((candidate) => candidate.id === id);
    if (!supplier) throw error(404, 'supplierNotFound');
    return supplier;
  }

  private findOrder(id: string): PurchaseOrder {
    const order = this.state().orders.find((candidate) => candidate.id === id);
    if (!order) throw error(404, 'purchaseOrderNotFound');
    return order;
  }

  private assertName(name: string, exceptId?: string): void {
    const trimmed = name.trim();
    if (trimmed.length < 2 || trimmed.length > 80) throw error(422, 'supplierNameInvalid');
    // COM-R9.
    if (supplierNameTaken(this.state().suppliers.map((supplier) => this.withTotals(supplier)), trimmed, exceptId)) {
      throw error(409, 'supplierNameTaken');
    }
  }

  private withTotals(supplier: StoredSupplier): Supplier {
    const orders = this.state().orders.filter(
      (order) => order.supplierId === supplier.id && order.status !== 'draft' && order.status !== 'cancelled',
    );
    return {
      ...supplier,
      orderCount: orders.length,
      due: orders.reduce((sum, order) => sum + cents(balanceOf(order)), 0) / 100,
    };
  }

  /** Validates an input like the API (422 with the field's code) and copies the variant names. */
  private fromInput(input: PurchaseOrderInput) {
    const supplier = this.findSupplier(input.supplierId);
    if (!supplier.isActive) throw error(409, 'supplierInactive');
    if (input.lines.length === 0) throw error(422, 'emptyPurchaseOrder');
    const lines = input.lines.map((line) => {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) throw error(422, 'invalidStockQuantity');
      if (!(line.unitCost >= 0) || !twoDecimals(line.unitCost)) throw error(422, 'negativeCostPrice');
      if (!(line.discount >= 0) || cents(line.discount) > line.quantity * cents(line.unitCost)) throw error(422, 'invalidDiscount');
      const info = mockVariantInfo(this.businessId, line.variantId);
      return {
        id: line.id,
        variantId: line.variantId,
        productId: info.productId,
        productName: info.productName,
        variantLabel: info.variantLabel,
        sku: info.sku,
        quantity: line.quantity,
        unitCost: line.unitCost,
        discount: line.discount,
        quantityReceived: 0,
      };
    });
    const totals = orderTotals({ lines, discount: input.discount, tax: input.tax });
    if (!(input.discount >= 0) || cents(input.discount) > cents(totals.subtotal)) throw error(422, 'invalidDiscount');
    if (!(input.tax >= 0)) throw error(422, 'invalidAmount');
    return {
      supplierId: supplier.id,
      supplierName: supplier.name,
      supplierPhone: supplier.phone,
      branchId: input.branchId,
      expectedDate: input.expectedDate,
      dueDate: input.dueDate,
      note: input.note,
      lines,
      ...totals,
    };
  }
}
