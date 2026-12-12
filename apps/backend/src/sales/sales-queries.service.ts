import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { CursorPage, decodeCursor, encodeCursor } from '../common/dtos/cursor';
import { notFound } from '../common/errors/app-error';
import { centsToNumber, sumCents, toCents } from '../common/money/money';
import {
  activeBranch,
  can,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { FilesService } from '../files/files.service';
import {
  type PaymentMethodType,
  toApiPaymentMethodType,
} from '../payments/payment-method.constants';
import {
  CustomerSalesQuery,
  ListReturnsQuery,
  ListSalesQuery,
  SalesSummaryQuery,
} from './dtos/sale.dtos';
import { SaleReturn } from './entities/sale-return.entity';
import { Sale } from './entities/sale.entity';
import {
  MethodRefDto,
  SaleDto,
  SaleReturnDto,
  toDbSaleStatus,
  toSaleDto,
  toSaleReturnDto,
} from './sales.mappers';

export interface SalesSummaryDto {
  /** Día local consultado, o null con `since`. */
  date: string | null;
  from: string;
  to: string;
  saleCount: number;
  soldUnits: number;
  /** Neto de devoluciones; las ventas anuladas no cuentan. */
  total: number;
  averageTicket: number;
  cashTotal: number;
  totalsByMethod: Array<MethodRefDto & { amount: number }>;
  refundCount: number;
  refundTotal: number;
  refundsByMethod: Array<MethodRefDto & { amount: number }>;
}

export interface ReceiptDto {
  business: {
    name: string;
    taxId: string | null;
    department: string;
    city: string | null;
    logoUrl: string | null;
  };
  branch: { name: string; address: string | null; phone: string | null };
  sale: SaleDto;
}

interface MethodRow {
  method_id: string;
  name: string;
  type: PaymentMethodType;
  is_cash: boolean;
  amount: string;
}

const SALE_RELATIONS = {
  lines: true,
  payments: true,
  returns: { lines: true },
  customer: true,
} as const;

/**
 * Lecturas de ventas de la sucursal activa. Sin `sale.view_all`, cada quien
 * ve solo sus ventas (`sale.view_own`).
 */
@Injectable()
export class SalesQueriesService {
  constructor(
    @InjectRepository(Sale)
    private readonly sales: Repository<Sale>,
    @InjectRepository(SaleReturn)
    private readonly returns: Repository<SaleReturn>,
    private readonly files: FilesService,
  ) {}

  async get(ctx: TenantContext, id: string): Promise<SaleDto> {
    return toSaleDto(
      await this.findVisible(ctx, id),
      can(ctx, 'product.view_cost'),
    );
  }

  /** Historial, más recientes primero (por `soldAt`), paginado por cursor. */
  async list(
    ctx: TenantContext,
    query: ListSalesQuery,
  ): Promise<CursorPage<SaleDto>> {
    const limit = query.limit ?? 30;
    const qb = this.sales
      .createQueryBuilder('s')
      .select(['s.id', 's.sold_at'])
      .where('s.business_id = :businessId', { businessId: ctx.businessId })
      .andWhere('s.branch_id = :branchId', { branchId: activeBranch(ctx) })
      .orderBy("date_trunc('milliseconds', s.sold_at)", 'DESC')
      .addOrderBy('s.id', 'DESC')
      .limit(limit + 1);
    if (!can(ctx, 'sale.view_all')) {
      qb.andWhere('s.cashier_user_id = :me', { me: ctx.userId });
    } else if (query.cashierId) {
      qb.andWhere('s.cashier_user_id = :cashierId', {
        cashierId: query.cashierId,
      });
    }
    if (query.from) qb.andWhere('s.sold_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('s.sold_at < :to', { to: query.to });
    if (query.number)
      qb.andWhere('s.number = :number', { number: query.number });
    if (query.status) {
      qb.andWhere('s.status = :status', {
        status: toDbSaleStatus(query.status),
      });
    }
    if (query.paymentMethodId) {
      qb.andWhere(
        'EXISTS (SELECT 1 FROM sale_payments p WHERE p.sale_id = s.id AND p.payment_method_id = :methodId)',
        { methodId: query.paymentMethodId },
      );
    }
    const cursor = decodeCursor(query.cursor);
    if (cursor) {
      qb.andWhere(
        "(date_trunc('milliseconds', s.sold_at), s.id) < (:cursorAt::timestamptz, :cursorId::uuid)",
        { cursorAt: cursor.at, cursorId: cursor.id },
      );
    }
    const rows = await qb.getMany();
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: await this.load(
        ctx,
        page.map((row) => row.id),
      ),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(last.sold_at, last.id)
          : null,
    };
  }

  /**
   * Compras de un cliente en todas las sucursales (más recientes primero),
   * para su ficha. Exige `sale.view_all` (lo pide la ruta).
   */
  async listByCustomer(
    ctx: TenantContext,
    customerId: string,
    query: CustomerSalesQuery,
  ): Promise<CursorPage<SaleDto>> {
    const limit = query.limit ?? 30;
    const qb = this.sales
      .createQueryBuilder('s')
      .select(['s.id', 's.sold_at'])
      .where('s.business_id = :businessId', { businessId: ctx.businessId })
      .andWhere('s.customer_id = :customerId', { customerId })
      .orderBy("date_trunc('milliseconds', s.sold_at)", 'DESC')
      .addOrderBy('s.id', 'DESC')
      .limit(limit + 1);
    const cursor = decodeCursor(query.cursor);
    if (cursor) {
      qb.andWhere(
        "(date_trunc('milliseconds', s.sold_at), s.id) < (:cursorAt::timestamptz, :cursorId::uuid)",
        { cursorAt: cursor.at, cursorId: cursor.id },
      );
    }
    const rows = await qb.getMany();
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: await this.load(
        ctx,
        page.map((row) => row.id),
      ),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(last.sold_at, last.id)
          : null,
    };
  }

  /**
   * Resumen para Inicio y el cierre: ventas por `soldAt`, devoluciones por
   * su fecha (como la app); totales por método netos de devoluciones.
   */
  async summary(
    ctx: TenantContext,
    query: SalesSummaryQuery,
  ): Promise<SalesSummaryDto> {
    const branchId = activeBranch(ctx);
    const own = !can(ctx, 'sale.view_all');
    const [range]: Array<{ from: Date; to: Date; date: string | null }> =
      await this.sales.query(
        query.since
          ? `SELECT $2::timestamptz AS from, now() AS to, NULL AS date`
          : `SELECT (d::timestamp AT TIME ZONE b.timezone) AS from,
                    ((d + 1)::timestamp AT TIME ZONE b.timezone) AS to,
                    to_char(d, 'YYYY-MM-DD') AS date
             FROM businesses b,
                  LATERAL (SELECT COALESCE($2::date, (now() AT TIME ZONE b.timezone)::date) AS d) day
             WHERE b.id = $1`,
        [ctx.businessId, query.since ?? query.date ?? null],
      );
    const params = [ctx.businessId, branchId, range.from, range.to, ctx.userId];
    const salesFilter = `s.business_id = $1 AND s.branch_id = $2
      AND s.sold_at >= $3 AND s.sold_at < $4 AND s.status <> 'cancelled'
      ${own ? 'AND s.cashier_user_id = $5' : 'AND $5::uuid IS NOT NULL'}`;

    const [counts]: Array<{ count: string; units: string | null }> =
      await this.sales.query(
        `SELECT COUNT(*) AS count,
                (SELECT SUM(l.quantity) FROM sale_lines l JOIN sales s ON s.id = l.sale_id
                 WHERE ${salesFilter}) AS units
         FROM sales s WHERE ${salesFilter}`,
        params,
      );
    const sold: MethodRow[] = await this.sales.query(
      `SELECT p.payment_method_id AS method_id, MAX(p.method_name) AS name,
              MAX(p.method_type) AS type, bool_or(p.is_cash) AS is_cash,
              SUM(p.amount) AS amount
       FROM sale_payments p JOIN sales s ON s.id = p.sale_id
       WHERE ${salesFilter}
       GROUP BY p.payment_method_id`,
      params,
    );
    const refunded: Array<MethodRow & { count: string }> =
      await this.sales.query(
        `SELECT r.refund_payment_method_id AS method_id,
                MAX(r.refund_method_name) AS name, MAX(r.refund_method_type) AS type,
                bool_or(r.refund_is_cash) AS is_cash, SUM(r.amount) AS amount,
                COUNT(*) AS count
         FROM sale_returns r
         WHERE r.business_id = $1 AND r.branch_id = $2
           AND r.created_at >= $3 AND r.created_at < $4
           ${own ? 'AND r.user_id = $5' : 'AND $5::uuid IS NOT NULL'}
         GROUP BY r.refund_payment_method_id`,
        params,
      );

    const net = new Map<string, MethodRefDto & { cents: number }>();
    const add = (row: MethodRow, sign: 1 | -1) => {
      const current = net.get(row.method_id) ?? {
        id: row.method_id,
        name: row.name,
        type: toApiPaymentMethodType(row.type),
        isCash: row.is_cash,
        cents: 0,
      };
      current.cents += sign * toCents(row.amount);
      net.set(row.method_id, current);
    };
    sold.forEach((row) => add(row, 1));
    refunded.forEach((row) => add(row, -1));
    const totalsByMethod = [...net.values()]
      .map(({ cents, ...method }) => ({ ...method, amount: cents }))
      .sort((a, b) => b.amount - a.amount);

    const saleCount = Number(counts.count);
    const total = sumCents(totalsByMethod.map((m) => m.amount));
    const refundTotal = sumCents(refunded.map((r) => toCents(r.amount)));
    return {
      date: range.date,
      from: range.from.toISOString(),
      to: range.to.toISOString(),
      saleCount,
      soldUnits: Number(counts.units ?? 0),
      total: centsToNumber(total),
      averageTicket: saleCount
        ? centsToNumber(Math.round(total / saleCount))
        : 0,
      cashTotal: centsToNumber(
        sumCents(totalsByMethod.filter((m) => m.isCash).map((m) => m.amount)),
      ),
      totalsByMethod: totalsByMethod.map((m) => ({
        ...m,
        amount: centsToNumber(m.amount),
      })),
      refundCount: sumCents(refunded.map((r) => Number(r.count))),
      refundTotal: centsToNumber(refundTotal),
      refundsByMethod: refunded.map((row) => ({
        id: row.method_id,
        name: row.name,
        type: toApiPaymentMethodType(row.type),
        isCash: row.is_cash,
        amount: centsToNumber(toCents(row.amount)),
      })),
    };
  }

  /** Datos del comprobante (nunca incluye costos). */
  async receipt(ctx: TenantContext, id: string): Promise<ReceiptDto> {
    const sale = toSaleDto(await this.findVisible(ctx, id), false);
    const [row]: Array<{
      name: string;
      nit: string | null;
      department: string;
      city: string | null;
      logo_file_id: string | null;
      branch_name: string;
      address: string | null;
      phone: string | null;
    }> = await this.sales.query(
      `SELECT b.name, b.nit, b.department, b.city, b.logo_file_id,
              br.name AS branch_name, br.address, br.phone
       FROM businesses b JOIN branches br ON br.business_id = b.id
       WHERE b.id = $1 AND br.id = $2`,
      [ctx.businessId, sale.branchId],
    );
    const logos = await this.files.urlsByIds([row.logo_file_id]);
    return {
      business: {
        name: row.name,
        taxId: row.nit,
        department: row.department,
        city: row.city,
        logoUrl: row.logo_file_id
          ? (logos.get(row.logo_file_id) ?? null)
          : null,
      },
      branch: { name: row.branch_name, address: row.address, phone: row.phone },
      sale,
    };
  }

  /** Devoluciones de la sucursal activa (más recientes primero). */
  async listReturns(
    ctx: TenantContext,
    query: ListReturnsQuery,
  ): Promise<Array<SaleReturnDto & { saleNumber: number }>> {
    const qb = this.returns
      .createQueryBuilder('r')
      .leftJoinAndSelect('r.lines', 'lines')
      .leftJoinAndSelect('r.sale', 'sale')
      .leftJoinAndSelect('sale.lines', 'sale_lines')
      .where('r.business_id = :businessId', { businessId: ctx.businessId })
      .andWhere('r.branch_id = :branchId', { branchId: activeBranch(ctx) })
      .orderBy('r.created_at', 'DESC')
      .take(200);
    if (query.from) qb.andWhere('r.created_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('r.created_at < :to', { to: query.to });
    const rows = await qb.getMany();
    return rows.map((ret) => ({
      ...toSaleReturnDto(ret, ret.sale.lines),
      saleNumber: ret.sale.number,
    }));
  }

  async getReturn(ctx: TenantContext, id: string): Promise<SaleReturnDto> {
    const ret = await this.returns.findOne({
      where: { id, business_id: ctx.businessId },
      relations: { lines: true, sale: { lines: true } },
    });
    if (!ret) throw notFound('saleNotFound', 'Return not found');
    return toSaleReturnDto(ret, ret.sale.lines);
  }

  /** Venta de la sucursal activa que el usuario puede ver. */
  private async findVisible(ctx: TenantContext, id: string): Promise<Sale> {
    const sale = await this.sales.findOne({
      where: { id, business_id: ctx.businessId },
      relations: SALE_RELATIONS,
      // El cliente borrado se sigue mostrando (CLI-R3).
      withDeleted: true,
    });
    if (
      !sale ||
      sale.branch_id !== activeBranch(ctx) ||
      (!can(ctx, 'sale.view_all') && sale.cashier_user_id !== ctx.userId)
    ) {
      throw notFound('saleNotFound', 'Sale not found', { saleId: id });
    }
    return sale;
  }

  /** Ventas completas en el orden de `ids`. */
  private async load(ctx: TenantContext, ids: string[]): Promise<SaleDto[]> {
    if (!ids.length) return [];
    const rows = await this.sales.find({
      where: { id: In(ids), business_id: ctx.businessId },
      relations: SALE_RELATIONS,
      withDeleted: true,
    });
    const withCost = can(ctx, 'product.view_cost');
    const byId = new Map(rows.map((row) => [row.id, row]));
    return ids.map((id) => toSaleDto(byId.get(id)!, withCost));
  }
}
