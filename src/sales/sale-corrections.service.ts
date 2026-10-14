import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import {
  conflict,
  forbidden,
  notFound,
  unprocessable,
} from '../common/errors/app-error';
import {
  centsToNumber,
  fromCents,
  sumCents,
  toCents,
} from '../common/money/money';
import { DocumentSequenceService } from '../common/sequences/document-sequence.service';
import {
  activeBranch,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { cleanText } from '../common/text/text';
import { CashSessionsService } from '../cash/cash-sessions.service';
import { CashSummaryService } from '../cash/cash-summary.service';
import { StockService } from '../inventory/stock.service';
import { PaymentMethodsService } from '../payments/payment-methods.service';
import { CreateReturnDto } from './dtos/sale.dtos';
import { SaleLine } from './entities/sale-line.entity';
import { SaleReturnLine } from './entities/sale-return-line.entity';
import { SaleReturn } from './entities/sale-return.entity';
import { Sale } from './entities/sale.entity';
import { deriveStatus, refundAmount } from './sale-rules';
import { SaleDto, SaleReturnDto } from './sales.mappers';
import { SalesQueriesService } from './sales-queries.service';

/** Anular y devolver (VEN-R8, VEN-R9), sin romper stock ni caja. */
@Injectable()
export class SaleCorrectionsService {
  constructor(
    @InjectRepository(Sale)
    private readonly sales: Repository<Sale>,
    @InjectRepository(SaleLine)
    private readonly lines: Repository<SaleLine>,
    @InjectRepository(SaleReturn)
    private readonly returns: Repository<SaleReturn>,
    @InjectRepository(SaleReturnLine)
    private readonly returnLines: Repository<SaleReturnLine>,
    private readonly stock: StockService,
    private readonly methods: PaymentMethodsService,
    private readonly cash: CashSessionsService,
    private readonly summaries: CashSummaryService,
    private readonly sequences: DocumentSequenceService,
    private readonly queries: SalesQueriesService,
    private readonly audit: AuditService,
  ) {}

  /**
   * Anula la venta completa mientras su sesión de caja siga abierta (o, sin
   * sesión, el mismo día local). Todo vuelve al stock y deja de sumar en caja.
   */
  @Transactional()
  async cancel(
    ctx: TenantContext,
    id: string,
    rawReason: string,
  ): Promise<SaleDto> {
    const reason = this.validReason(rawReason);
    const sale = await this.lockSale(ctx, id);
    if (sale.status === 'cancelled') {
      throw conflict('saleAlreadyCancelled', 'Sale is already cancelled');
    }
    if (sale.status !== 'completed') {
      throw conflict('saleHasReturns', 'Sale has returns; return the rest');
    }
    await this.assertCancelWindow(ctx, sale);

    const lines = await this.lines.find({ where: { sale_id: id } });
    await this.stock.apply({
      businessId: ctx.businessId,
      branchId: sale.branch_id,
      userId: ctx.userId,
      sourceType: 'sale',
      sourceId: id,
      lines: lines.map((line) => ({
        variantId: line.variant_id,
        delta: line.quantity,
        type: 'cancellation',
        note: reason,
      })),
    });
    await this.sales.update(id, {
      status: 'cancelled',
      cancelled_at: new Date(),
      cancelled_by: ctx.userId,
      cancelled_by_name: await this.userName(ctx.userId),
      cancel_reason: reason,
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'sale.cancelled',
      entity: 'sale',
      entityId: id,
      data: { number: sale.number, total: sale.total, reason },
    });
    return this.queries.get(ctx, id);
  }

  /**
   * Devolución parcial o total (VEN-R9, VEN-R10). La venta se bloquea
   * `FOR UPDATE` (devoluciones de la misma venta en fila); el reembolso en
   * efectivo bloquea la sesión y no puede dejar el esperado bajo 0.
   */
  @Transactional()
  async createReturn(
    ctx: TenantContext,
    saleId: string,
    dto: CreateReturnDto,
  ): Promise<{ return: SaleReturnDto; sale: SaleDto }> {
    const existing = await this.returns.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
      select: { id: true, sale_id: true },
    });
    if (existing) return this.result(ctx, existing.sale_id, existing.id);

    const reason = this.validReason(dto.reason);
    const inputs = dto.lines.filter((line) => line.quantity > 0);
    if (!inputs.length) {
      throw unprocessable('emptyReturn', 'Choose at least one unit to return');
    }
    if (new Set(inputs.map((l) => l.saleLineId)).size !== inputs.length) {
      throw unprocessable('validationFailed', 'Each sale line only once');
    }

    const sale = await this.lockSale(ctx, saleId);
    if (sale.status === 'cancelled') {
      throw conflict('saleAlreadyCancelled', 'Sale is cancelled');
    }
    await this.assertReturnWindow(ctx, sale);
    const refundMethod = await this.refundMethodFor(
      ctx,
      sale.id,
      dto.refundPaymentMethodId,
    );
    const session = await this.cash.lockOpen(
      ctx,
      dto.cashSessionId,
      refundMethod.is_cash ? 'update' : 'share',
    );

    const saleLines = await this.lines.find({ where: { sale_id: sale.id } });
    const refunded = await this.refundedByLine(sale.id);
    const computed = inputs.map((input) => {
      const line = saleLines.find((l) => l.id === input.saleLineId);
      if (!line) {
        throw notFound('notFound', 'Sale line not found', {
          saleLineId: input.saleLineId,
        });
      }
      const amount = refundAmount(
        {
          total: toCents(line.line_total),
          quantity: line.quantity,
          returnedQuantity: line.returned_quantity,
          refunded: refunded.get(line.id) ?? 0,
        },
        input.quantity,
      );
      return { line, input, amount, restock: input.restock ?? true };
    });
    const total = sumCents(computed.map((c) => c.amount));

    if (refundMethod.is_cash) {
      const available = await this.summaries.expectedCents(session);
      if (available - total < 0) {
        throw conflict('insufficientCash', 'Not enough cash to refund', {
          available: centsToNumber(available),
        });
      }
    }

    for (const { line, input } of computed) {
      // Respaldo del bloqueo: nunca más devuelto que vendido.
      const updated: unknown[] = await this.lines.query(
        `UPDATE sale_lines SET returned_quantity = returned_quantity + $2
         WHERE id = $1 AND returned_quantity + $2 <= quantity RETURNING id`,
        [line.id, input.quantity],
      );
      if (!(updated[0] as unknown[])?.length) {
        throw conflict(
          'returnQuantityExceeded',
          'Cannot return more than what is left on the line',
          { saleLineId: line.id },
        );
      }
      line.returned_quantity += input.quantity;
    }

    const number = await this.sequences.next(
      ctx.businessId,
      'sale_return',
      sale.branch_id,
    );
    await this.returns.insert({
      id: dto.id,
      business_id: ctx.businessId,
      branch_id: sale.branch_id,
      sale_id: sale.id,
      number,
      cash_session_id: session.id,
      refund_payment_method_id: refundMethod.id,
      refund_method_type: refundMethod.type,
      refund_method_name: refundMethod.name,
      refund_is_cash: refundMethod.is_cash,
      amount: fromCents(total),
      reason,
      user_id: ctx.userId,
      user_name: await this.userName(ctx.userId),
    });
    await this.returnLines.insert(
      computed.map(({ line, input, amount, restock }) => ({
        return_id: dto.id,
        sale_line_id: line.id,
        quantity: input.quantity,
        amount: fromCents(amount),
        restock,
      })),
    );
    await this.stock.apply({
      businessId: ctx.businessId,
      branchId: sale.branch_id,
      userId: ctx.userId,
      sourceType: 'sale_return',
      sourceId: dto.id,
      lines: computed
        .filter((c) => c.restock)
        .map(({ line, input }) => ({
          variantId: line.variant_id,
          delta: input.quantity,
          type: 'return',
          note: reason,
        })),
    });
    await this.sales.update(sale.id, {
      status: deriveStatus(
        saleLines.map((l) => ({
          quantity: l.quantity,
          returnedQuantity: l.returned_quantity,
        })),
      ),
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'sale.returned',
      entity: 'sale_return',
      entityId: dto.id,
      data: {
        saleId: sale.id,
        amount: fromCents(total),
        refundMethod: refundMethod.name,
        reason,
      },
    });
    return this.result(ctx, sale.id, dto.id);
  }

  private async result(ctx: TenantContext, saleId: string, returnId: string) {
    const sale = await this.queries.get(ctx, saleId);
    return { return: sale.returns.find((r) => r.id === returnId)!, sale };
  }

  /** Venta de la sucursal activa, bloqueada para corregirla. */
  private async lockSale(ctx: TenantContext, id: string): Promise<Sale> {
    const [sale]: Sale[] = await this.sales.query(
      `SELECT * FROM sales WHERE id = $1 AND business_id = $2 FOR UPDATE`,
      [id, ctx.businessId],
    );
    if (!sale) throw notFound('saleNotFound', 'Sale not found', { saleId: id });
    if (sale.branch_id !== activeBranch(ctx)) {
      throw forbidden('branchForbidden', 'Switch to the branch of the sale', {
        branchId: sale.branch_id,
      });
    }
    return sale;
  }

  /** VEN-R8 / CAJ-R8: con la sesión de la venta abierta. */
  private async assertCancelWindow(ctx: TenantContext, sale: Sale) {
    if (sale.cash_session_id) {
      // FOR SHARE: un cierre simultáneo espera a la anulación.
      const [session]: Array<{ status: string }> = await this.sales.query(
        `SELECT status FROM cash_sessions WHERE id = $1 FOR SHARE`,
        [sale.cash_session_id],
      );
      if (session?.status !== 'open') {
        throw conflict(
          'saleCancelWindowClosed',
          'The cash session of this sale is closed; register a return',
        );
      }
      return;
    }
    const [{ same_day }]: Array<{ same_day: boolean }> = await this.sales.query(
      `SELECT ($2::timestamptz AT TIME ZONE b.timezone)::date
              = (now() AT TIME ZONE b.timezone)::date AS same_day
       FROM businesses b WHERE b.id = $1`,
      [ctx.businessId, sale.sold_at],
    );
    if (!same_day) {
      throw conflict(
        'saleCancelWindowClosed',
        'Only sales from today can be cancelled; register a return',
      );
    }
  }

  /** Hasta el final del día local `soldAt + return_window_days` (VEN-R9). */
  private async assertReturnWindow(ctx: TenantContext, sale: Sale) {
    const [{ open }]: Array<{ open: boolean }> = await this.sales.query(
      `SELECT now() < (((($2::timestamptz AT TIME ZONE b.timezone)::date
                         + s.return_window_days + 1)::timestamp) AT TIME ZONE b.timezone) AS open
       FROM businesses b JOIN business_settings s ON s.business_id = b.id
       WHERE b.id = $1`,
      [ctx.businessId, sale.sold_at],
    );
    if (!open) {
      throw conflict('returnWindowClosed', 'The return window has closed');
    }
  }

  /** Uno de los métodos de la venta, o el efectivo (`invalidRefundMethod`). */
  private async refundMethodFor(
    ctx: TenantContext,
    saleId: string,
    methodId: string,
  ) {
    const cashMethod = await this.methods.cashMethod(ctx);
    const used: Array<{ payment_method_id: string }> = await this.sales.query(
      `SELECT DISTINCT payment_method_id FROM sale_payments WHERE sale_id = $1`,
      [saleId],
    );
    const allowed = new Set([
      cashMethod.id,
      ...used.map((row) => row.payment_method_id),
    ]);
    if (!allowed.has(methodId)) {
      throw unprocessable(
        'invalidRefundMethod',
        'Refund with a method of the sale or in cash',
      );
    }
    return methodId === cashMethod.id
      ? cashMethod
      : this.methods.findOwned(ctx, methodId);
  }

  private async refundedByLine(saleId: string) {
    const rows: Array<{ sale_line_id: string; amount: string }> =
      await this.sales.query(
        `SELECT rl.sale_line_id, SUM(rl.amount) AS amount
         FROM sale_return_lines rl JOIN sale_returns r ON r.id = rl.return_id
         WHERE r.sale_id = $1 GROUP BY rl.sale_line_id`,
        [saleId],
      );
    return new Map(rows.map((row) => [row.sale_line_id, toCents(row.amount)]));
  }

  private validReason(raw: string): string {
    const reason = cleanText(raw ?? '');
    if (!reason) {
      throw unprocessable('reasonRequired', 'Write a reason');
    }
    return reason;
  }

  private async userName(userId: string): Promise<string> {
    const [row]: Array<{ display_name: string }> = await this.sales.query(
      `SELECT display_name FROM users WHERE id = $1`,
      [userId],
    );
    return row?.display_name ?? 'Usuario';
  }
}
