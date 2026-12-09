import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { CashMovementsService } from '../../cash/cash-movements.service';
import { AuditService } from '../../common/audit/audit.service';
import { conflict, unprocessable } from '../../common/errors/app-error';
import {
  centsToNumber,
  fromCents,
  sumCents,
  toCents,
} from '../../common/money/money';
import { formatDocumentNumber } from '../../common/sequences/document-sequence.service';
import {
  assertPermission,
  type TenantContext,
} from '../../common/tenancy/tenant-context';
import { cleanText } from '../../common/text/text';
import { PaymentMethodsService } from '../../payments/payment-methods.service';
import { PayablesQuery, PayPurchaseDto } from './dtos/purchase-order.dtos';
import { PurchaseOrder } from './entities/purchase-order.entity';
import { PurchasePayment } from './entities/purchase-payment.entity';
import {
  paymentStatusOf,
  PurchaseOrderDto,
  PurchaseOrderSummaryDto,
  PurchaseOrdersService,
  toSummary,
} from './purchase-orders.service';
import { amountDueCents } from './purchase-rules';

export interface PayableOrderDto extends PurchaseOrderSummaryDto {
  /** Vencida: `dueDate` antes de hoy (zona del negocio). */
  overdue: boolean;
}

export interface PayablesDto {
  /** Saldo de todas las órdenes listadas. */
  total: number;
  /** Parte del total que ya venció. */
  overdue: number;
  /** Por proveedor, el que más se debe primero. */
  suppliers: Array<{
    supplier: { id: string; name: string; phone: string | null };
    balance: number;
    overdue: number;
    orderCount: number;
  }>;
  /** Las que vencen primero arriba; sin fecha al final. */
  orders: PayableOrderDto[];
}

/** Hasta cuántas órdenes devuelve "Por pagar". */
const PAYABLES_LIMIT = 500;

/** Monto adeudado en SQL (COM-R6b), para órdenes no canceladas. */
const DUE_SQL =
  '(CASE WHEN po.closed_with_pending THEN po.received_amount ELSE po.total END)';

/**
 * Pagos a proveedores (COM-R7/R8) y cuentas por pagar. Un pago desde caja
 * crea la salida de efectivo en la misma transacción.
 */
@Injectable()
export class PurchasePaymentsService {
  constructor(
    @InjectRepository(PurchasePayment)
    private readonly payments: Repository<PurchasePayment>,
    @InjectRepository(PurchaseOrder)
    private readonly orders: Repository<PurchaseOrder>,
    private readonly purchaseOrders: PurchaseOrdersService,
    private readonly methods: PaymentMethodsService,
    private readonly cash: CashMovementsService,
    private readonly audit: AuditService,
  ) {}

  /** Un abono; reintentar con el mismo id no duplica. */
  @Transactional()
  async pay(
    ctx: TenantContext,
    orderId: string,
    dto: PayPurchaseDto,
  ): Promise<PurchaseOrderDto> {
    const existing = await this.payments.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
    });
    if (existing)
      return this.purchaseOrders.get(ctx, existing.purchase_order_id);

    const order = await this.purchaseOrders.lockOwned(ctx, orderId);
    this.purchaseOrders.assertStatus(order, [
      'confirmed',
      'partially_received',
      'received',
    ]);
    const amount = toCents(dto.amount);
    if (amount <= 0) {
      throw unprocessable('validationFailed', 'Payment amount must be > 0');
    }
    const method = (
      await this.methods.findUsable(ctx, [dto.paymentMethodId])
    ).get(dto.paymentMethodId)!;
    const reference = dto.reference ? cleanText(dto.reference) || null : null;
    if (method.requires_reference && !reference) {
      throw unprocessable(
        'paymentReferenceRequired',
        'This payment method needs a reference',
      );
    }
    const due = amountDueCents({
      status: order.status,
      closedWithPending: order.closed_with_pending,
      totalCents: toCents(order.total),
      receivedCents: toCents(order.received_amount),
    });
    const paid = toCents(order.paid_amount);
    if (paid + amount > due) {
      throw conflict('paymentExceedsDue', 'More than what is owed', {
        balance: centsToNumber(Math.max(due - paid, 0)),
      });
    }

    const number = formatDocumentNumber('purchase_order', order.number);
    let cashMovementId: string | null = null;
    if (dto.fromCashSessionId) {
      if (!method.is_cash) {
        throw unprocessable(
          'validationFailed',
          'Only a cash payment can come out of the register',
        );
      }
      assertPermission(ctx, 'cash.movement');
      const [supplier]: Array<{ name: string }> = await this.orders.query(
        `SELECT name FROM suppliers WHERE id = $1`,
        [order.supplier_id],
      );
      const movement = await this.cash.recordAutomaticOut(ctx, {
        sessionId: dto.fromCashSessionId,
        amountCents: amount,
        reason: 'supplierPayment',
        description: `Pago ${number} · ${supplier?.name ?? ''}`,
        sourceType: 'purchase_payment',
        sourceId: dto.id,
      });
      cashMovementId = movement.id;
    }

    await this.payments.insert({
      id: dto.id,
      business_id: ctx.businessId,
      purchase_order_id: order.id,
      payment_method_id: method.id,
      method_name: method.name,
      is_cash: method.is_cash,
      amount: fromCents(amount),
      reference,
      note: dto.note ? cleanText(dto.note) || null : null,
      user_id: ctx.userId,
      cash_movement_id: cashMovementId,
    });
    await this.orders.update(order.id, {
      paid_amount: fromCents(paid + amount),
      payment_status: paymentStatusOf(paid + amount, due),
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'purchase.paid',
      entity: 'purchase_order',
      entityId: order.id,
      data: {
        number,
        amount: fromCents(amount),
        method: method.name,
        cashSessionId: dto.fromCashSessionId ?? null,
      },
    });
    return this.purchaseOrders.get(ctx, order.id);
  }

  /**
   * Órdenes con saldo (confirmadas, recibidas o cerradas con pendientes), de
   * las sucursales que el usuario ve, y el resumen por proveedor.
   */
  async payables(
    ctx: TenantContext,
    query: PayablesQuery,
  ): Promise<PayablesDto> {
    const params: unknown[] = [ctx.businessId];
    const where: string[] = [
      'po.business_id = $1',
      `po.status IN ('confirmed', 'partially_received', 'received')`,
      `${DUE_SQL} - po.paid_amount > 0`,
    ];
    if (ctx.branchIds !== 'all') {
      params.push([...ctx.branchIds]);
      where.push(`po.branch_id = ANY($${params.length})`);
    }
    if (query.supplierId) {
      params.push(query.supplierId);
      where.push(`po.supplier_id = $${params.length}`);
    }
    if (query.dueBefore) {
      params.push(query.dueBefore);
      where.push(`po.due_date <= $${params.length}`);
    }
    const rows: Array<{ id: string; overdue: boolean }> =
      await this.orders.query(
        `SELECT po.id,
                (po.due_date IS NOT NULL
                 AND po.due_date < (now() AT TIME ZONE b.timezone)::date)
                  AS overdue
           FROM purchase_orders po
           JOIN businesses b ON b.id = po.business_id
          WHERE ${where.join(' AND ')}
          ORDER BY po.due_date ASC NULLS LAST, po.created_at ASC, po.id ASC
          LIMIT ${PAYABLES_LIMIT}`,
        params,
      );
    const loaded = rows.length
      ? await this.orders.find({
          where: { id: In(rows.map((row) => row.id)) },
          relations: { supplier: true, branch: true, lines: true },
        })
      : [];
    const byId = new Map(loaded.map((order) => [order.id, order]));
    const orders: PayableOrderDto[] = rows.map((row) => ({
      ...toSummary(byId.get(row.id)!),
      overdue: row.overdue,
    }));

    const suppliers = new Map<
      string,
      PayablesDto['suppliers'][number] & {
        balanceCents: number;
        overdueCents: number;
      }
    >();
    for (const order of orders) {
      const balance = toCents(order.balance);
      const entry = suppliers.get(order.supplier.id) ?? {
        supplier: order.supplier,
        balance: 0,
        overdue: 0,
        orderCount: 0,
        balanceCents: 0,
        overdueCents: 0,
      };
      entry.balanceCents += balance;
      if (order.overdue) entry.overdueCents += balance;
      entry.orderCount += 1;
      suppliers.set(order.supplier.id, entry);
    }
    const balances = orders.map((order) => toCents(order.balance));
    return {
      total: centsToNumber(sumCents(balances)),
      overdue: centsToNumber(
        sumCents(
          orders.filter((o) => o.overdue).map((o) => toCents(o.balance)),
        ),
      ),
      suppliers: [...suppliers.values()]
        .sort((a, b) => b.balanceCents - a.balanceCents)
        .map(({ supplier, orderCount, balanceCents, overdueCents }) => ({
          supplier,
          balance: centsToNumber(balanceCents),
          overdue: centsToNumber(overdueCents),
          orderCount,
        })),
      orders,
    };
  }
}
