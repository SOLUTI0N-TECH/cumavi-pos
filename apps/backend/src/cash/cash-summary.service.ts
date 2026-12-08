import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { centsToNumber, toCents } from '../common/money/money';
import { toApiPaymentMethodType } from '../payments/payment-method.constants';
import type { PaymentMethodType } from '../payments/payment-method.constants';
import { CashSession, CloseSnapshot } from './entities/cash-session.entity';

export interface CashSummary extends CloseSnapshot {
  openingAmount: number;
  expectedAmount: number;
}

interface MethodRow {
  method_id: string;
  name: string;
  type: PaymentMethodType;
  is_cash: boolean;
  amount: string;
}

/**
 * Resumen en vivo de una sesión y **única fórmula del efectivo esperado**
 * (CAJ-R4): apertura + pagos en efectivo de ventas no anuladas (ya netos del
 * cambio) − reembolsos en efectivo hechos en la sesión + entradas − salidas.
 */
@Injectable()
export class CashSummaryService {
  constructor(
    @InjectRepository(CashSession)
    private readonly sessions: Repository<CashSession>,
  ) {}

  async summary(session: CashSession): Promise<CashSummary> {
    // Consultas secuenciales: comparten la conexión de la transacción.
    const [{ count: saleCount }]: Array<{ count: string }> =
      await this.sessions.query(
        `SELECT COUNT(*) AS count FROM sales
         WHERE cash_session_id = $1 AND status <> 'cancelled'`,
        [session.id],
      );
    const sales: MethodRow[] = await this.sessions.query(
      `SELECT p.payment_method_id AS method_id, MAX(p.method_name) AS name,
              MAX(p.method_type) AS type, bool_or(p.is_cash) AS is_cash,
              SUM(p.amount) AS amount
       FROM sale_payments p JOIN sales s ON s.id = p.sale_id
       WHERE s.cash_session_id = $1 AND s.status <> 'cancelled'
       GROUP BY p.payment_method_id`,
      [session.id],
    );
    const [{ count: refundCount }]: Array<{ count: string }> =
      await this.sessions.query(
        `SELECT COUNT(*) AS count FROM sale_returns WHERE cash_session_id = $1`,
        [session.id],
      );
    const refunds: MethodRow[] = await this.sessions.query(
      `SELECT refund_payment_method_id AS method_id,
              MAX(refund_method_name) AS name, MAX(refund_method_type) AS type,
              bool_or(refund_is_cash) AS is_cash, SUM(amount) AS amount
       FROM sale_returns WHERE cash_session_id = $1
       GROUP BY refund_payment_method_id`,
      [session.id],
    );
    const [movements]: Array<{ cash_in: string; cash_out: string }> =
      await this.sessions.query(
        `SELECT COALESCE(SUM(amount) FILTER (WHERE type = 'in'), 0) AS cash_in,
                COALESCE(SUM(amount) FILTER (WHERE type = 'out'), 0) AS cash_out
         FROM cash_movements WHERE session_id = $1`,
        [session.id],
      );

    const cashOf = (rows: MethodRow[]) =>
      rows
        .filter((row) => row.is_cash)
        .reduce((sum, row) => sum + toCents(row.amount), 0);
    const opening = toCents(session.opening_amount);
    const cashIn = toCents(movements.cash_in);
    const cashOut = toCents(movements.cash_out);
    const expected =
      opening + cashOf(sales) - cashOf(refunds) + cashIn - cashOut;

    return {
      openingAmount: centsToNumber(opening),
      sales: { count: Number(saleCount), byMethod: this.byMethod(sales) },
      refunds: { count: Number(refundCount), byMethod: this.byMethod(refunds) },
      cashIn: centsToNumber(cashIn),
      cashOut: centsToNumber(cashOut),
      expectedAmount: centsToNumber(expected),
    };
  }

  /** Efectivo esperado en centavos (salidas y reembolsos no lo dejan < 0). */
  async expectedCents(session: CashSession): Promise<number> {
    return toCents((await this.summary(session)).expectedAmount);
  }

  private byMethod(rows: MethodRow[]) {
    return rows
      .map((row) => ({
        methodId: row.method_id,
        name: row.name,
        type: toApiPaymentMethodType(row.type),
        isCash: row.is_cash,
        amount: centsToNumber(toCents(row.amount)),
      }))
      .sort(
        (a, b) => Number(b.isCash) - Number(a.isCash) || b.amount - a.amount,
      );
  }
}
