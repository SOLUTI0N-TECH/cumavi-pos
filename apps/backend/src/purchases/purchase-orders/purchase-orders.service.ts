import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../../common/audit/audit.service';
import {
  CursorPage,
  decodeCursor,
  encodeCursor,
} from '../../common/dtos/cursor';
import {
  conflict,
  forbidden,
  notFound,
  unprocessable,
} from '../../common/errors/app-error';
import { afterCommit } from '../../common/events/after-commit';
import {
  DOMAIN_EVENTS,
  type PurchaseReceivedEvent,
} from '../../common/events/domain-events';
import {
  centsToNumber,
  fromCents,
  sumCents,
  toCents,
} from '../../common/money/money';
import {
  DocumentSequenceService,
  formatDocumentNumber,
} from '../../common/sequences/document-sequence.service';
import {
  activeBranch,
  assertBranch,
  canAccessBranch,
  type TenantContext,
} from '../../common/tenancy/tenant-context';
import { cleanText, nationalNumber } from '../../common/text/text';
import { BranchesService } from '../../business/branches.service';
import { ProductsService } from '../../catalog/products/products.service';
import { CostService } from '../../inventory/cost.service';
import { StockService } from '../../inventory/stock.service';
import { SuppliersService } from '../suppliers/suppliers.service';
import {
  ApiPurchaseStatus,
  CancelPurchaseDto,
  CreatePurchaseOrderDto,
  ListPurchaseOrdersQuery,
  PurchaseOrderInputDto,
  ReceivePurchaseDto,
  toApiPurchaseStatus,
  toDbPurchaseStatus,
} from './dtos/purchase-order.dtos';
import { PurchaseOrderLine } from './entities/purchase-order-line.entity';
import {
  PurchaseOrder,
  PurchasePaymentStatus,
  PurchaseStatus,
} from './entities/purchase-order.entity';
import { PurchasePayment } from './entities/purchase-payment.entity';
import {
  PurchaseReceipt,
  PurchaseReceiptLine,
} from './entities/purchase-receipt.entity';
import {
  amountDueCents,
  purchaseTotals,
  receivedValueCents,
} from './purchase-rules';

interface Person {
  id: string;
  name: string;
}

export interface PurchaseOrderSummaryDto {
  id: string;
  number: number;
  displayNumber: string;
  status: ApiPurchaseStatus;
  paymentStatus: PurchasePaymentStatus;
  closedWithPending: boolean;
  branch: { id: string; name: string };
  supplier: { id: string; name: string; phone: string | null };
  expectedDate: string | null;
  dueDate: string | null;
  total: number;
  receivedAmount: number;
  paidAmount: number;
  /** Lo que se debe al proveedor (COM-R6/R7). */
  amountDue: number;
  /** amountDue − paidAmount. */
  balance: number;
  lineCount: number;
  unitsOrdered: number;
  unitsReceived: number;
  createdAt: string;
}

export interface PurchaseOrderLineDto {
  id: string;
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string | null;
  quantityOrdered: number;
  quantityReceived: number;
  quantityPending: number;
  unitCost: number;
  discountAmount: number;
  lineTotal: number;
  /** Costo con el que entra cada unidad (descuentos e impuesto prorrateados). */
  effectiveUnitCost: number;
}

export interface PurchaseReceiptDto {
  id: string;
  receivedAt: string;
  receivedBy: Person;
  note: string | null;
  lines: Array<{ orderLineId: string; quantity: number; unitCost: number }>;
}

export interface PurchasePaymentDto {
  id: string;
  paidAt: string;
  amount: number;
  method: { id: string; name: string; isCash: boolean };
  reference: string | null;
  note: string | null;
  paidBy: Person;
  /** Salió del efectivo de una caja (COM-R8). */
  fromCash: boolean;
}

export interface PurchaseOrderDto extends PurchaseOrderSummaryDto {
  subtotal: number;
  discountAmount: number;
  taxAmount: number;
  note: string | null;
  cancelReason: string | null;
  createdBy: Person;
  confirmedAt: string | null;
  cancelledAt: string | null;
  lines: PurchaseOrderLineDto[];
  receipts: PurchaseReceiptDto[];
  payments: PurchasePaymentDto[];
}

const RECEIVABLE: PurchaseStatus[] = ['confirmed', 'partially_received'];

/**
 * Órdenes de compra y recepciones (docs/modulos/compras.md, B9). Cada
 * recepción ingresa stock en la sucursal destino y actualiza el costo.
 */
@Injectable()
export class PurchaseOrdersService {
  constructor(
    @InjectRepository(PurchaseOrder)
    private readonly orders: Repository<PurchaseOrder>,
    @InjectRepository(PurchaseOrderLine)
    private readonly lines: Repository<PurchaseOrderLine>,
    @InjectRepository(PurchaseReceipt)
    private readonly receipts: Repository<PurchaseReceipt>,
    @InjectRepository(PurchaseReceiptLine)
    private readonly receiptLines: Repository<PurchaseReceiptLine>,
    @InjectRepository(PurchasePayment)
    private readonly payments: Repository<PurchasePayment>,
    private readonly suppliers: SuppliersService,
    private readonly products: ProductsService,
    private readonly branches: BranchesService,
    private readonly sequences: DocumentSequenceService,
    private readonly stock: StockService,
    private readonly costs: CostService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  /** Borrador con líneas. Reintentar con el mismo id no duplica. */
  @Transactional()
  async create(
    ctx: TenantContext,
    dto: CreatePurchaseOrderDto,
  ): Promise<PurchaseOrderDto> {
    const existing = await this.orders.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
    });
    if (existing) return this.get(ctx, existing.id);

    const branchId = await this.destination(ctx, dto.branchId);
    const fields = await this.draftFields(ctx, dto);
    const number = await this.sequences.next(
      ctx.businessId,
      'purchase_order',
      ctx.businessId,
    );
    await this.orders.insert({
      id: dto.id,
      business_id: ctx.businessId,
      branch_id: branchId,
      number,
      created_by: ctx.userId,
      ...fields.header,
    });
    await this.lines.insert(
      fields.lines.map((line) => ({ ...line, purchase_order_id: dto.id })),
    );
    return this.get(ctx, dto.id);
  }

  /** Reemplaza un borrador (COM-R1: confirmada ya no se edita). */
  @Transactional()
  async replace(
    ctx: TenantContext,
    id: string,
    dto: PurchaseOrderInputDto,
  ): Promise<PurchaseOrderDto> {
    const order = await this.lockOwned(ctx, id);
    this.assertStatus(order, ['draft']);
    const branchId = await this.destination(
      ctx,
      dto.branchId ?? order.branch_id,
    );
    const fields = await this.draftFields(ctx, dto);
    await this.lines.delete({ purchase_order_id: id });
    await this.orders.update(id, { branch_id: branchId, ...fields.header });
    await this.lines.insert(
      fields.lines.map((line) => ({ ...line, purchase_order_id: id })),
    );
    return this.get(ctx, id);
  }

  /** Congela líneas y totales. */
  @Transactional()
  async confirm(ctx: TenantContext, id: string): Promise<PurchaseOrderDto> {
    const order = await this.lockOwned(ctx, id);
    if (order.status === 'confirmed') return this.get(ctx, id);
    this.assertStatus(order, ['draft']);
    await this.orders.update(id, {
      status: 'confirmed',
      confirmed_at: new Date(),
      confirmed_by: ctx.userId,
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'purchase.confirmed',
      entity: 'purchase_order',
      entityId: id,
      data: {
        number: formatDocumentNumber('purchase_order', order.number),
        total: order.total,
      },
    });
    return this.get(ctx, id);
  }

  /**
   * Recepción (COM-R3/R4): en la sucursal destino; por línea, recibido ≤
   * pedido. Actualiza el costo y luego ingresa el stock.
   */
  @Transactional()
  async receive(
    ctx: TenantContext,
    id: string,
    dto: ReceivePurchaseDto,
  ): Promise<PurchaseOrderDto> {
    const order = await this.lockOwned(ctx, id);
    const done = await this.receipts.findOne({
      where: { id: dto.id, purchase_order_id: id },
    });
    if (done) return this.get(ctx, id);

    assertBranch(ctx, order.branch_id);
    if (activeBranch(ctx) !== order.branch_id) {
      throw forbidden(
        'branchForbidden',
        'Switch to the destination branch to receive',
        { branchId: order.branch_id },
      );
    }
    this.assertStatus(order, RECEIVABLE);

    const requested = new Map<string, number>();
    for (const line of dto.lines) {
      if (!Number.isInteger(line.quantity) || line.quantity <= 0) {
        throw unprocessable(
          'invalidStockQuantity',
          'Quantity must be a whole number above 0',
          { orderLineId: line.orderLineId },
        );
      }
      requested.set(
        line.orderLineId,
        (requested.get(line.orderLineId) ?? 0) + line.quantity,
      );
    }
    if (!requested.size) {
      throw unprocessable('emptyGoodsReceipt', 'Receive at least one line');
    }

    const orderLines = await this.lines.find({
      where: { purchase_order_id: id },
    });
    const byId = new Map(orderLines.map((line) => [line.id, line]));
    const unknown = [...requested.keys()].find((lineId) => !byId.has(lineId));
    if (unknown) {
      throw unprocessable('validationFailed', 'Line is not in the order', {
        orderLineId: unknown,
      });
    }

    let receivedCents = 0;
    const received: Array<{ line: PurchaseOrderLine; quantity: number }> = [];
    for (const lineId of [...requested.keys()].sort()) {
      const line = byId.get(lineId)!;
      const quantity = requested.get(lineId)!;
      // Respaldo del bloqueo: nunca más recibido que pedido. El driver
      // devuelve [filas, cantidad] en un UPDATE … RETURNING.
      const [updated] = await this.lines.query<
        [Array<{ quantity_received: number }>, number]
      >(
        `UPDATE purchase_order_lines
         SET quantity_received = quantity_received + $2
         WHERE id = $1 AND quantity_received + $2 <= quantity_ordered
         RETURNING quantity_received`,
        [lineId, quantity],
      );
      if (!updated.length) {
        throw conflict(
          'receiveQuantityExceeded',
          'More than what is pending in the order',
          {
            orderLineId: lineId,
            pending: line.quantity_ordered - line.quantity_received,
          },
        );
      }
      const after = updated[0].quantity_received;
      const allocated = toCents(line.allocated_total);
      receivedCents +=
        receivedValueCents(allocated, line.quantity_ordered, after) -
        receivedValueCents(allocated, line.quantity_ordered, after - quantity);
      line.quantity_received = after;
      received.push({ line, quantity });
    }

    await this.receipts.insert({
      id: dto.id,
      purchase_order_id: id,
      branch_id: order.branch_id,
      received_by: ctx.userId,
      note: dto.note ? cleanText(dto.note) : null,
    });
    await this.receiptLines.insert(
      received.map(({ line, quantity }) => ({
        receipt_id: dto.id,
        order_line_id: line.id,
        quantity,
        unit_cost: line.unit_cost_effective,
      })),
    );

    await this.costs.applyReceiptCosts(
      ctx.businessId,
      received.map(({ line, quantity }) => ({
        variantId: line.variant_id,
        quantity,
        unitCostCents: toCents(line.unit_cost_effective),
      })),
    );
    const supplier = await this.suppliers.findOwned(
      ctx.businessId,
      order.supplier_id,
    );
    const displayNumber = formatDocumentNumber('purchase_order', order.number);
    await this.stock.apply({
      businessId: ctx.businessId,
      branchId: order.branch_id,
      userId: ctx.userId,
      sourceType: 'purchase_receipt',
      sourceId: dto.id,
      lines: received.map(({ line, quantity }) => ({
        variantId: line.variant_id,
        delta: quantity,
        type: 'purchase',
        note: `Compra ${displayNumber} · ${supplier.name}`,
        unitCostCents: toCents(line.unit_cost_effective),
      })),
    });

    const complete = orderLines.every(
      (line) => line.quantity_received >= line.quantity_ordered,
    );
    await this.orders.update(id, {
      status: complete ? 'received' : 'partially_received',
      received_amount: fromCents(
        toCents(order.received_amount) + receivedCents,
      ),
    });
    const units = sumCents(received.map((r) => r.quantity));
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'purchase.received',
      entity: 'purchase_order',
      entityId: id,
      data: { number: displayNumber, receiptId: dto.id, units },
    });

    const event: PurchaseReceivedEvent = {
      businessId: ctx.businessId,
      branchId: order.branch_id,
      purchaseOrderId: id,
      displayNumber,
      supplierName: supplier.name,
      units,
      complete,
      receivedByUserId: ctx.userId,
    };
    afterCommit(() => this.events.emit(DOMAIN_EVENTS.purchaseReceived, event));
    return this.get(ctx, id);
  }

  /**
   * COM-R6: sin recepciones pasa a `cancelled`; con recepciones, lo recibido
   * se queda y lo pendiente se cierra (`received` + `closedWithPending`).
   */
  @Transactional()
  async cancel(
    ctx: TenantContext,
    id: string,
    dto: CancelPurchaseDto,
  ): Promise<PurchaseOrderDto> {
    const order = await this.lockOwned(ctx, id);
    if (order.status === 'cancelled' || order.closed_with_pending) {
      return this.get(ctx, id);
    }
    this.assertStatus(order, ['draft', 'confirmed', 'partially_received']);
    const closing = order.status === 'partially_received';
    const status: PurchaseStatus = closing ? 'received' : 'cancelled';
    const due = amountDueCents({
      status,
      closedWithPending: closing,
      totalCents: toCents(order.total),
      receivedCents: toCents(order.received_amount),
    });
    const paid = toCents(order.paid_amount);
    if (paid > due) {
      throw conflict(
        'paymentExceedsDue',
        'Payments exceed what would be owed',
        { paidAmount: centsToNumber(paid), amountDue: centsToNumber(due) },
      );
    }
    await this.orders.update(id, {
      status,
      closed_with_pending: closing,
      cancelled_at: new Date(),
      cancelled_by: ctx.userId,
      cancel_reason: dto.reason ? cleanText(dto.reason) : null,
      payment_status: paymentStatusOf(paid, due),
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: closing ? 'purchase.closed' : 'purchase.cancelled',
      entity: 'purchase_order',
      entityId: id,
      data: {
        number: formatDocumentNumber('purchase_order', order.number),
        reason: dto.reason ?? null,
      },
    });
    return this.get(ctx, id);
  }

  /** Más nuevas primero, de las sucursales que el usuario puede ver. */
  async list(
    ctx: TenantContext,
    query: ListPurchaseOrdersQuery,
  ): Promise<CursorPage<PurchaseOrderSummaryDto>> {
    const limit = query.limit ?? 30;
    // Primero los ids de la página; luego las órdenes con sus relaciones.
    const qb = this.orders
      .createQueryBuilder('o')
      .select(['o.id', 'o.created_at'])
      .where('o.business_id = :businessId', { businessId: ctx.businessId })
      .orderBy("date_trunc('milliseconds', o.created_at)", 'DESC')
      .addOrderBy('o.id', 'DESC');
    if (ctx.branchIds !== 'all') {
      qb.andWhere('o.branch_id IN (:...branchIds)', {
        branchIds: [...ctx.branchIds],
      });
    }
    if (query.status?.length) {
      qb.andWhere('o.status IN (:...statuses)', {
        statuses: query.status.map(toDbPurchaseStatus),
      });
    }
    if (query.paymentStatus) {
      qb.andWhere('o.payment_status = :paymentStatus', {
        paymentStatus: query.paymentStatus,
      });
    }
    if (query.supplierId) {
      qb.andWhere('o.supplier_id = :supplierId', {
        supplierId: query.supplierId,
      });
    }
    if (query.branchId) {
      qb.andWhere('o.branch_id = :branchId', { branchId: query.branchId });
    }
    if (query.from) qb.andWhere('o.created_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('o.created_at < :to', { to: query.to });
    const cursor = decodeCursor(query.cursor);
    if (cursor) {
      qb.andWhere(
        "(date_trunc('milliseconds', o.created_at), o.id) < (:cursorAt::timestamptz, :cursorId::uuid)",
        { cursorAt: cursor.at, cursorId: cursor.id },
      );
    }
    const ids = await qb.limit(limit + 1).getMany();
    const page = ids.slice(0, limit).map((row) => row.id);
    const rows = page.length
      ? await this.orders.find({
          where: { id: In(page) },
          relations: { supplier: true, branch: true, lines: true },
        })
      : [];
    const byId = new Map(rows.map((row) => [row.id, row]));
    const items = page.map((orderId) => toSummary(byId.get(orderId)!));
    const last = byId.get(page[page.length - 1]);
    return {
      items,
      nextCursor:
        ids.length > limit && last
          ? encodeCursor(last.created_at, last.id)
          : null,
    };
  }

  async get(ctx: TenantContext, id: string): Promise<PurchaseOrderDto> {
    const order = await this.orders.findOne({
      where: { id, business_id: ctx.businessId },
      relations: { supplier: true, branch: true, lines: true },
    });
    if (!order || !canAccessBranch(ctx, order.branch_id)) {
      throw notFound('purchaseOrderNotFound', 'Purchase order not found', {
        purchaseOrderId: id,
      });
    }
    const receipts = await this.receipts.find({
      where: { purchase_order_id: id },
      relations: { lines: true },
      order: { received_at: 'ASC' },
    });
    const payments = await this.payments.find({
      where: { purchase_order_id: id },
      order: { paid_at: 'ASC', id: 'ASC' },
    });
    const people = await this.people([
      order.created_by,
      ...receipts.map((r) => r.received_by),
      ...payments.map((p) => p.user_id),
    ]);
    const person = (userId: string): Person => ({
      id: userId,
      name: people.get(userId) ?? '',
    });
    return {
      ...toSummary(order),
      subtotal: centsToNumber(toCents(order.subtotal)),
      discountAmount: centsToNumber(toCents(order.discount_amount)),
      taxAmount: centsToNumber(toCents(order.tax_amount)),
      note: order.note,
      cancelReason: order.cancel_reason,
      createdBy: person(order.created_by),
      confirmedAt: order.confirmed_at?.toISOString() ?? null,
      cancelledAt: order.cancelled_at?.toISOString() ?? null,
      lines: [...order.lines]
        .sort((a, b) => a.position - b.position)
        .map((line) => ({
          id: line.id,
          productId: line.product_id,
          variantId: line.variant_id,
          productName: line.product_name,
          variantLabel: line.variant_label,
          quantityOrdered: line.quantity_ordered,
          quantityReceived: line.quantity_received,
          quantityPending: line.quantity_ordered - line.quantity_received,
          unitCost: money(line.unit_cost),
          discountAmount: money(line.discount_amount),
          lineTotal: money(line.line_total),
          effectiveUnitCost: money(line.unit_cost_effective),
        })),
      receipts: receipts.map((receipt) => ({
        id: receipt.id,
        receivedAt: receipt.received_at.toISOString(),
        receivedBy: person(receipt.received_by),
        note: receipt.note,
        lines: receipt.lines.map((line) => ({
          orderLineId: line.order_line_id,
          quantity: line.quantity,
          unitCost: money(line.unit_cost),
        })),
      })),
      payments: payments.map((payment) => ({
        id: payment.id,
        paidAt: payment.paid_at.toISOString(),
        amount: money(payment.amount),
        method: {
          id: payment.payment_method_id,
          name: payment.method_name,
          isCash: payment.is_cash,
        },
        reference: payment.reference,
        note: payment.note,
        paidBy: person(payment.user_id),
        fromCash: payment.cash_movement_id !== null,
      })),
    };
  }

  /** La orden bloqueada `FOR UPDATE`; otra sucursal sin acceso no existe. */
  async lockOwned(ctx: TenantContext, id: string): Promise<PurchaseOrder> {
    const [row]: PurchaseOrder[] = await this.orders.query(
      `SELECT * FROM purchase_orders WHERE id = $1 AND business_id = $2 FOR UPDATE`,
      [id, ctx.businessId],
    );
    if (!row || !canAccessBranch(ctx, row.branch_id)) {
      throw notFound('purchaseOrderNotFound', 'Purchase order not found', {
        purchaseOrderId: id,
      });
    }
    return row;
  }

  assertStatus(order: PurchaseOrder, allowed: PurchaseStatus[]): void {
    if (!allowed.includes(order.status)) {
      throw conflict(
        'invalidPurchaseTransition',
        'Not allowed in this status',
        { status: toApiPurchaseStatus(order.status) },
      );
    }
  }

  private async destination(
    ctx: TenantContext,
    branchId: string,
  ): Promise<string> {
    const branch = await this.branches.findOwned(ctx, branchId);
    if (!branch.is_active) {
      throw notFound('branchNotFound', 'Destination branch is not active');
    }
    assertBranch(ctx, branchId);
    return branchId;
  }

  /** Proveedor, líneas y totales de un borrador (COM-R2). */
  private async draftFields(ctx: TenantContext, dto: PurchaseOrderInputDto) {
    const supplier = await this.suppliers.findUsable(
      ctx.businessId,
      dto.supplierId,
    );
    if (!dto.lines.length) {
      throw unprocessable('emptyGoodsReceipt', 'Add at least one line');
    }
    const resolved: Array<{
      variantId: string;
      productId: string;
      productName: string;
      variantLabel: string | null;
    }> = [];
    for (const input of dto.lines) {
      const variant = await this.products.resolveVariant(
        ctx,
        input.productId,
        input.variantId,
      );
      if (resolved.some((r) => r.variantId === variant.id)) {
        throw unprocessable('validationFailed', 'Variant added twice', {
          variantId: variant.id,
        });
      }
      const product = await this.products.findOwned(ctx, input.productId);
      resolved.push({
        variantId: variant.id,
        productId: product.id,
        productName: product.name,
        variantLabel: variant.label || null,
      });
    }
    const totals = purchaseTotals(
      dto.lines.map((line) => ({
        quantity: line.quantity,
        unitCostCents: toCents(line.unitCost),
        discountCents: toCents(line.discountAmount ?? 0),
      })),
      toCents(dto.discountAmount ?? 0),
      toCents(dto.taxAmount ?? 0),
    );
    return {
      header: {
        supplier_id: supplier.id,
        expected_date: dto.expectedDate ?? null,
        due_date: dto.dueDate ?? null,
        subtotal: fromCents(totals.subtotalCents),
        discount_amount: fromCents(totals.discountCents),
        tax_amount: fromCents(totals.taxCents),
        total: fromCents(totals.totalCents),
        note: dto.note ? cleanText(dto.note) || null : null,
      },
      lines: dto.lines.map((line, index) => ({
        position: index,
        product_id: resolved[index].productId,
        variant_id: resolved[index].variantId,
        product_name: resolved[index].productName,
        variant_label: resolved[index].variantLabel,
        quantity_ordered: line.quantity,
        quantity_received: 0,
        unit_cost: fromCents(toCents(line.unitCost)),
        discount_amount: fromCents(toCents(line.discountAmount ?? 0)),
        line_total: fromCents(totals.lines[index].lineTotalCents),
        allocated_total: fromCents(totals.lines[index].allocatedCents),
        unit_cost_effective: fromCents(
          totals.lines[index].effectiveUnitCostCents,
        ),
      })),
    };
  }

  private async people(ids: string[]): Promise<Map<string, string>> {
    const unique = [...new Set(ids)];
    if (!unique.length) return new Map();
    const rows: Array<{ id: string; display_name: string }> =
      await this.orders.query(
        `SELECT id, display_name FROM users WHERE id = ANY($1)`,
        [unique],
      );
    return new Map(rows.map((row) => [row.id, row.display_name]));
  }
}

function money(value: string): number {
  return centsToNumber(toCents(value));
}

export function paymentStatusOf(
  paidCents: number,
  dueCents: number,
): PurchasePaymentStatus {
  if (paidCents <= 0) return 'unpaid';
  return paidCents >= dueCents ? 'paid' : 'partial';
}

export function toSummary(order: PurchaseOrder): PurchaseOrderSummaryDto {
  const totalCents = toCents(order.total);
  const receivedCents = toCents(order.received_amount);
  const paidCents = toCents(order.paid_amount);
  const dueCents = amountDueCents({
    status: order.status,
    closedWithPending: order.closed_with_pending,
    totalCents,
    receivedCents,
  });
  const lines = order.lines ?? [];
  return {
    id: order.id,
    number: order.number,
    displayNumber: formatDocumentNumber('purchase_order', order.number),
    status: toApiPurchaseStatus(order.status),
    paymentStatus: order.payment_status,
    closedWithPending: order.closed_with_pending,
    branch: { id: order.branch.id, name: order.branch.name },
    supplier: {
      id: order.supplier.id,
      name: order.supplier.name,
      phone: order.supplier.phone_e164
        ? nationalNumber(order.supplier.phone_e164)
        : null,
    },
    expectedDate: order.expected_date,
    dueDate: order.due_date,
    total: centsToNumber(totalCents),
    receivedAmount: centsToNumber(receivedCents),
    paidAmount: centsToNumber(paidCents),
    amountDue: centsToNumber(dueCents),
    balance: centsToNumber(Math.max(dueCents - paidCents, 0)),
    lineCount: lines.length,
    unitsOrdered: sumCents(lines.map((l) => l.quantity_ordered)),
    unitsReceived: sumCents(lines.map((l) => l.quantity_received)),
    createdAt: order.created_at.toISOString(),
  };
}
