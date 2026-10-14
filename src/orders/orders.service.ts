import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { CursorPage, decodeCursor, encodeCursor } from '../common/dtos/cursor';
import { notFound, unprocessable } from '../common/errors/app-error';
import { afterCommit } from '../common/events/after-commit';
import { fromCents, sumCents, toCents } from '../common/money/money';
import {
  activeBranch,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { cleanText } from '../common/text/text';
import { RealtimeService } from '../realtime/realtime.service';
import { SaleDto } from '../sales/sales.mappers';
import { SalesQueriesService } from '../sales/sales-queries.service';
import { SalesService } from '../sales/sales.service';
import {
  ChangeOrderStatusDto,
  CheckoutOrderDto,
  EditOrderDto,
  ListOrdersQuery,
} from './dtos/order.dtos';
import { OrderLine } from './entities/order-line.entity';
import { OrderStatusChange } from './entities/order-status-change.entity';
import { Order } from './entities/order.entity';
import {
  assertCanCheckout,
  assertEditable,
  assertTransition,
} from './order-rules';
import { OrderDto, toOrderDto } from './orders.mappers';

/** Bandeja de pedidos de la sucursal activa (ecommerce.md §2, F12). */
@Injectable()
export class OrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderLine) private readonly lines: Repository<OrderLine>,
    @InjectRepository(OrderStatusChange)
    private readonly history: Repository<OrderStatusChange>,
    private readonly sales: SalesService,
    private readonly saleQueries: SalesQueriesService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Más nuevos primero. */
  async list(
    ctx: TenantContext,
    query: ListOrdersQuery,
  ): Promise<CursorPage<OrderDto>> {
    const limit = query.limit ?? 50;
    const qb = this.orders
      .createQueryBuilder('o')
      .select(['o.id', 'o.created_at'])
      .where('o.business_id = :businessId', { businessId: ctx.businessId })
      .andWhere('o.branch_id = :branchId', { branchId: activeBranch(ctx) })
      .orderBy("date_trunc('milliseconds', o.created_at)", 'DESC')
      .addOrderBy('o.id', 'DESC')
      .limit(limit + 1);
    if (query.status?.length) {
      qb.andWhere('o.status IN (:...statuses)', { statuses: query.status });
    }
    if (query.from) qb.andWhere('o.created_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('o.created_at < :to', { to: query.to });
    const cursor = decodeCursor(query.cursor);
    if (cursor) {
      qb.andWhere(
        "(date_trunc('milliseconds', o.created_at), o.id) < (:at::timestamptz, :id::uuid)",
        { at: cursor.at, id: cursor.id },
      );
    }
    const rows = await qb.getMany();
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const loaded = page.length
      ? await this.orders.find({
          where: { id: In(page.map((r) => r.id)) },
          relations: { lines: true, history: true },
        })
      : [];
    const byId = new Map(loaded.map((o) => [o.id, o]));
    return {
      items: page.map((row) => toOrderDto(byId.get(row.id)!)),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(last.created_at, last.id)
          : null,
    };
  }

  async get(ctx: TenantContext, id: string): Promise<OrderDto> {
    return toOrderDto(await this.findInBranch(ctx, id));
  }

  /** ECO-R10: cantidades (0 quita la línea) y costo de envío. */
  @Transactional()
  async edit(
    ctx: TenantContext,
    id: string,
    dto: EditOrderDto,
  ): Promise<OrderDto> {
    const order = await this.lock(ctx, id);
    assertEditable(order.status);
    const lines = await this.lines.find({ where: { order_id: id } });
    for (const change of dto.lines ?? []) {
      const line = lines.find((l) => l.id === change.id);
      if (!line) {
        throw notFound('notFound', 'Order line not found', {
          lineId: change.id,
        });
      }
      line.quantity = change.quantity;
    }
    const kept = lines.filter((l) => l.quantity > 0);
    if (!kept.length) {
      throw unprocessable('orderEmpty', 'An order needs at least one product');
    }
    for (const line of lines) {
      if (line.quantity === 0) {
        await this.lines.delete(line.id);
      } else {
        await this.lines.update(line.id, {
          quantity: line.quantity,
          line_total: fromCents(toCents(line.unit_price) * line.quantity),
        });
      }
    }
    const deliveryFee =
      dto.deliveryFee === undefined
        ? toCents(order.delivery_fee)
        : this.validFee(dto.deliveryFee);
    await this.saveTotals(order, kept, deliveryFee);
    await this.history.insert({
      order_id: id,
      from_status: order.status,
      to_status: order.status,
      user_id: ctx.userId,
      user_name: await this.userName(ctx.userId),
      is_edit: true,
    });
    return this.updated(ctx, id);
  }

  /** ECO-R8. Cancelar exige motivo; al confirmar se puede fijar el envío. */
  @Transactional()
  async changeStatus(
    ctx: TenantContext,
    id: string,
    dto: ChangeOrderStatusDto,
  ): Promise<OrderDto> {
    const order = await this.lock(ctx, id);
    assertTransition(order.status, dto.to);
    const note = dto.note ? cleanText(dto.note) || null : null;
    if (dto.to === 'cancelled' && !note) {
      throw unprocessable('reasonRequired', 'Write why the order is cancelled');
    }
    const patch: Partial<Order> = { status: dto.to };
    if (dto.to === 'cancelled') patch.cancel_reason = note;
    if (dto.deliveryFee !== undefined) {
      assertEditable(order.status);
      const lines = await this.lines.find({ where: { order_id: id } });
      await this.saveTotals(order, lines, this.validFee(dto.deliveryFee));
    }
    await this.orders.update(id, patch);
    await this.history.insert({
      order_id: id,
      from_status: order.status,
      to_status: dto.to,
      user_id: ctx.userId,
      user_name: await this.userName(ctx.userId),
      note,
    });
    return this.updated(ctx, id);
  }

  /**
   * "Cobrar pedido" (ECO-R9): venta con los precios del pedido y su envío en
   * la caja abierta; el pedido queda `delivered`. Idempotente por `saleId`
   * (y `UQ_sales_order` impide dos ventas para un pedido).
   */
  @Transactional()
  async checkout(
    ctx: TenantContext,
    id: string,
    dto: CheckoutOrderDto,
  ): Promise<{ order: OrderDto; sale: SaleDto }> {
    const order = await this.lock(ctx, id);
    if (order.sale_id) {
      return {
        order: await this.get(ctx, id),
        sale: await this.saleQueries.get(ctx, order.sale_id),
      };
    }
    assertCanCheckout(order.status);
    const lines = await this.lines.find({
      where: { order_id: id },
      order: { position: 'ASC' },
    });
    const sale = await this.sales.create(
      ctx,
      {
        id: dto.saleId,
        cashSessionId: dto.cashSessionId,
        soldAt: dto.soldAt ?? new Date().toISOString(),
        note: `Pedido #${order.number}`,
        lines: lines.map((line) => ({
          productId: line.product_id,
          variantId: line.variant_id,
          quantity: line.quantity,
        })),
        payments: dto.payments,
      },
      {
        orderId: order.id,
        unitPrices: new Map(
          lines.map((line) => [line.variant_id, toCents(line.unit_price)]),
        ),
        deliveryFee: toCents(order.delivery_fee),
        customerId: order.customer_id,
      },
    );
    await this.orders.update(id, { status: 'delivered', sale_id: sale.id });
    await this.history.insert({
      order_id: id,
      from_status: order.status,
      to_status: 'delivered',
      user_id: ctx.userId,
      user_name: await this.userName(ctx.userId),
      note: `Venta ${sale.displayNumber}`,
    });
    return { order: await this.updated(ctx, id), sale };
  }

  private async saveTotals(
    order: Order,
    lines: Array<Pick<OrderLine, 'unit_price' | 'quantity'>>,
    deliveryFee: number,
  ) {
    const subtotal = sumCents(
      lines.map((l) => toCents(l.unit_price) * l.quantity),
    );
    await this.orders.update(order.id, {
      subtotal: fromCents(subtotal),
      delivery_fee: fromCents(deliveryFee),
      total: fromCents(subtotal + deliveryFee),
    });
  }

  private validFee(value: number): number {
    const cents = toCents(value);
    if (cents < 0) {
      throw unprocessable(
        'invalidDeliveryFee',
        'Delivery fee cannot be negative',
      );
    }
    return cents;
  }

  /** Avisa a la bandeja de otros dispositivos al confirmar. */
  private async updated(ctx: TenantContext, id: string): Promise<OrderDto> {
    const dto = await this.get(ctx, id);
    afterCommit(() =>
      this.realtime.toBranch(dto.branchId, 'order.updated', dto),
    );
    return dto;
  }

  private async lock(ctx: TenantContext, id: string): Promise<Order> {
    const [row]: Order[] = await this.orders.query(
      `SELECT * FROM orders WHERE id = $1 AND business_id = $2 FOR UPDATE`,
      [id, ctx.businessId],
    );
    if (!row || row.branch_id !== activeBranch(ctx)) {
      throw notFound('orderNotFound', 'Order not found', { orderId: id });
    }
    return row;
  }

  private async findInBranch(ctx: TenantContext, id: string): Promise<Order> {
    const order = await this.orders.findOne({
      where: { id, business_id: ctx.businessId },
      relations: { lines: true, history: true },
    });
    if (!order || order.branch_id !== activeBranch(ctx)) {
      throw notFound('orderNotFound', 'Order not found', { orderId: id });
    }
    return order;
  }

  private async userName(userId: string): Promise<string> {
    const [row]: Array<{ display_name: string }> = await this.orders.query(
      `SELECT display_name FROM users WHERE id = $1`,
      [userId],
    );
    return row?.display_name ?? 'Usuario';
  }
}
