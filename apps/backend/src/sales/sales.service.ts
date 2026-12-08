import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { conflict, unprocessable } from '../common/errors/app-error';
import {
  centsToNumber,
  fromCents,
  sumCents,
  toCents,
} from '../common/money/money';
import { DocumentSequenceService } from '../common/sequences/document-sequence.service';
import {
  activeBranch,
  assertPermission,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { cleanText } from '../common/text/text';
import { CashSessionsService } from '../cash/cash-sessions.service';
import { CustomersService } from '../customers/customers.service';
import type { CashSession } from '../cash/entities/cash-session.entity';
import { ProductsService } from '../catalog/products/products.service';
import { PricingService } from '../catalog/products/pricing.service';
import { StockService } from '../inventory/stock.service';
import { PaymentMethodsService } from '../payments/payment-methods.service';
import {
  CreateSaleDto,
  QuoteSaleDto,
  SaleLineInputDto,
} from './dtos/sale.dtos';
import { SaleLine } from './entities/sale-line.entity';
import { SalePayment } from './entities/sale-payment.entity';
import { Sale } from './entities/sale.entity';
import { computeTotals, validatePayments } from './sale-rules';
import { SaleDto } from './sales.mappers';
import { SalesQueriesService } from './sales-queries.service';

/**
 * Venta que cobra un pedido en línea (B7, ECO-R9): precios del pedido (no
 * se recalculan), costo de envío y enlace al pedido.
 */
export interface SaleOrigin {
  orderId: string;
  /** `{variantId: centavos}` del pedido. */
  unitPrices: Map<string, number>;
  deliveryFee: number;
  customerId: string | null;
}

/** Una línea del carrito con producto, variante, precio y costo resueltos. */
interface PricedLine {
  productId: string;
  variantId: string;
  productName: string;
  variantLabel: string | null;
  unitPrice: number;
  unitCost: number;
  quantity: number;
}

export interface SaleQuoteDto {
  subtotal: number;
  discount: number;
  total: number;
  lines: Array<{
    productId: string;
    variantId: string | null;
    productName: string;
    variantLabel: string | null;
    unitPrice: number;
    quantity: number;
    lineSubtotal: number;
    discountAmount: number;
    lineTotal: number;
    /** Stock de la sucursal activa. */
    stock: number;
  }>;
}

/** Cotizar y registrar ventas (docs/modulos/ventas.md). */
@Injectable()
export class SalesService {
  constructor(
    @InjectRepository(Sale)
    private readonly sales: Repository<Sale>,
    @InjectRepository(SaleLine)
    private readonly lines: Repository<SaleLine>,
    @InjectRepository(SalePayment)
    private readonly payments: Repository<SalePayment>,
    private readonly products: ProductsService,
    private readonly pricing: PricingService,
    private readonly stock: StockService,
    private readonly methods: PaymentMethodsService,
    private readonly cash: CashSessionsService,
    private readonly sequences: DocumentSequenceService,
    private readonly queries: SalesQueriesService,
    private readonly customers: CustomersService,
  ) {}

  /** Totales y prorrateo con los precios vigentes, sin guardar nada. */
  async quote(ctx: TenantContext, dto: QuoteSaleDto): Promise<SaleQuoteDto> {
    const branchId = activeBranch(ctx);
    const priced = await this.priceLines(ctx, branchId, dto.lines, false);
    const totals = computeTotals(priced, toCents(dto.discount ?? 0));
    const stock = await this.stock.quantities(
      branchId,
      priced.map((line) => line.variantId),
    );
    return {
      subtotal: centsToNumber(totals.subtotal),
      discount: centsToNumber(totals.discount),
      total: centsToNumber(totals.total),
      lines: priced.map((line, i) => ({
        productId: line.productId,
        variantId: line.variantLabel ? line.variantId : null,
        productName: line.productName,
        variantLabel: line.variantLabel,
        unitPrice: centsToNumber(line.unitPrice),
        quantity: line.quantity,
        lineSubtotal: centsToNumber(totals.lines[i].subtotal),
        discountAmount: centsToNumber(totals.lines[i].discount),
        lineTotal: centsToNumber(totals.lines[i].total),
        stock: stock.get(line.variantId) ?? 0,
      })),
    };
  }

  /**
   * Registra la venta en una transacción (ventas.md §11): sesión de caja
   * (`FOR SHARE`) → precios → totales y pagos → número → venta, líneas y
   * pagos → stock. Si falta stock no se guarda nada. Reenviar el mismo `id`
   * devuelve la venta existente.
   */
  @Transactional()
  async create(
    ctx: TenantContext,
    dto: CreateSaleDto,
    origin?: SaleOrigin,
  ): Promise<SaleDto> {
    const existing = await this.sales.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
      select: { id: true },
    });
    if (existing) return this.queries.get(ctx, existing.id);

    const branchId = activeBranch(ctx);
    const session = await this.sessionFor(ctx, dto.cashSessionId);
    if (!dto.lines.length) {
      throw unprocessable('emptyCart', 'Add at least one product');
    }
    const priced = await this.priceLines(
      ctx,
      branchId,
      dto.lines,
      !origin,
      origin?.unitPrices,
    );
    const customerId = dto.customerId
      ? (await this.customers.findOwned(ctx, dto.customerId)).id
      : (origin?.customerId ?? null);
    const discount = toCents(dto.discount ?? 0);
    if (discount > 0) assertPermission(ctx, 'sale.discount');
    const totals = computeTotals(priced, discount);
    const deliveryFee = origin?.deliveryFee ?? 0;
    const grandTotal = totals.total + deliveryFee;

    const methods = await this.methods.findUsable(
      ctx,
      dto.payments.map((p) => p.paymentMethodId),
    );
    const checked = validatePayments(
      grandTotal,
      dto.payments.map((payment) => {
        const method = methods.get(payment.paymentMethodId)!;
        return {
          amount: toCents(payment.amount),
          tendered:
            payment.tendered === undefined ? null : toCents(payment.tendered),
          reference: payment.reference ?? null,
          isCash: method.is_cash,
          requiresReference: method.requires_reference,
        };
      }),
    );

    const number = await this.sequences.next(ctx.businessId, 'sale', branchId);
    const [user]: Array<{ display_name: string }> = await this.sales.query(
      `SELECT display_name FROM users WHERE id = $1`,
      [ctx.userId],
    );
    await this.sales.insert({
      id: dto.id,
      business_id: ctx.businessId,
      branch_id: branchId,
      cash_register_id: session?.cash_register_id ?? null,
      cash_session_id: session?.id ?? null,
      number,
      channel: origin ? 'online_order' : 'pos',
      order_id: origin?.orderId ?? null,
      customer_id: customerId,
      subtotal: fromCents(totals.subtotal),
      discount_amount: fromCents(totals.discount),
      delivery_fee: fromCents(deliveryFee),
      total: fromCents(grandTotal),
      total_cost: fromCents(
        sumCents(priced.map((line) => line.unitCost * line.quantity)),
      ),
      amount_received: fromCents(checked.received),
      change_amount: fromCents(checked.change),
      note: dto.note ? cleanText(dto.note) || null : null,
      cashier_user_id: ctx.userId,
      cashier_name: user?.display_name ?? 'Usuario',
      sold_at: new Date(dto.soldAt),
    });
    await this.lines.insert(
      priced.map((line, i) => ({
        sale_id: dto.id,
        position: i + 1,
        product_id: line.productId,
        variant_id: line.variantId,
        product_name: line.productName,
        variant_label: line.variantLabel,
        unit_price: fromCents(line.unitPrice),
        quantity: line.quantity,
        line_subtotal: fromCents(totals.lines[i].subtotal),
        discount_amount: fromCents(totals.lines[i].discount),
        line_total: fromCents(totals.lines[i].total),
        unit_cost: fromCents(line.unitCost),
      })),
    );
    if (dto.payments.length) {
      await this.payments.insert(
        dto.payments.map((payment, i) => {
          const method = methods.get(payment.paymentMethodId)!;
          const amounts = checked.payments[i];
          return {
            sale_id: dto.id,
            payment_method_id: method.id,
            position: i + 1,
            method_type: method.type,
            method_name: method.name,
            is_cash: method.is_cash,
            amount: fromCents(amounts.amount),
            tendered:
              amounts.tendered === null ? null : fromCents(amounts.tendered),
            change: amounts.change === null ? null : fromCents(amounts.change),
            reference: payment.reference?.trim() || null,
          };
        }),
      );
    }
    await this.stock.apply({
      businessId: ctx.businessId,
      branchId,
      userId: ctx.userId,
      sourceType: 'sale',
      sourceId: dto.id,
      lines: priced.map((line) => ({
        variantId: line.variantId,
        delta: -line.quantity,
        type: 'sale',
      })),
    });
    return this.queries.get(ctx, dto.id);
  }

  /**
   * Sesión abierta de la sucursal (CAJ-R3, VEN-R5). Sin sesión solo si el
   * negocio activó `allow_sale_without_session`.
   */
  private async sessionFor(
    ctx: TenantContext,
    sessionId: string | null | undefined,
  ): Promise<CashSession | null> {
    if (sessionId) return this.cash.lockOpen(ctx, sessionId, 'share');
    const [settings]: Array<{ allow_sale_without_session: boolean }> =
      await this.sales.query(
        `SELECT allow_sale_without_session FROM business_settings WHERE business_id = $1`,
        [ctx.businessId],
      );
    if (!settings?.allow_sale_without_session) {
      throw conflict('cashSessionRequired', 'Open the cash register first');
    }
    return null;
  }

  /**
   * Producto y variante del negocio, activos, con el precio vigente de la
   * sucursal (VEN-R2) y el costo actual (VEN-R7). Con `checkExpected`, un
   * `expectedUnitPrice` distinto → 409 `priceChanged` con los precios nuevos.
   */
  private async priceLines(
    ctx: TenantContext,
    branchId: string,
    inputs: SaleLineInputDto[],
    checkExpected: boolean,
    fixedPrices?: Map<string, number>,
  ): Promise<PricedLine[]> {
    const resolved: Array<Omit<PricedLine, 'unitPrice'>> = [];
    for (const input of inputs) {
      const product = await this.products.findOwned(ctx, input.productId);
      const variant = await this.products.resolveVariant(
        ctx,
        input.productId,
        input.variantId,
      );
      // Un pedido se cobra aunque el producto se haya archivado después.
      if (!fixedPrices && (!product.is_active || !variant.is_active)) {
        throw conflict('productArchived', 'Product is archived', {
          productId: product.id,
        });
      }
      resolved.push({
        productId: product.id,
        variantId: variant.id,
        productName: product.name,
        variantLabel: variant.is_default ? null : variant.label || null,
        unitCost: toCents(variant.cost),
        quantity: input.quantity,
      });
    }
    const prices =
      fixedPrices ??
      (await this.pricing.resolveMany(
        branchId,
        resolved.map((line) => line.variantId),
      ));
    const priced = resolved.map((line) => ({
      ...line,
      unitPrice: prices.get(line.variantId)!,
    }));

    if (checkExpected) {
      const changed = priced
        .map((line, i) => ({ line, expected: inputs[i].expectedUnitPrice }))
        .filter(
          ({ line, expected }) =>
            expected !== undefined && toCents(expected) !== line.unitPrice,
        );
      if (changed.length) {
        throw conflict('priceChanged', 'Some prices changed', {
          lines: changed.map(({ line, expected }) => ({
            productId: line.productId,
            variantId: line.variantLabel ? line.variantId : null,
            expected,
            current: centsToNumber(line.unitPrice),
          })),
        });
      }
    }
    return priced;
  }
}
