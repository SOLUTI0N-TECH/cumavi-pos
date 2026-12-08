import { HttpStatus, Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes } from 'crypto';
import { MoreThan, Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import {
  AppError,
  conflict,
  notFound,
  unprocessable,
} from '../common/errors/app-error';
import { afterCommit } from '../common/events/after-commit';
import {
  DOMAIN_EVENTS,
  type OrderCreatedEvent,
} from '../common/events/domain-events';
import {
  centsToNumber,
  fromCents,
  sumCents,
  toCents,
} from '../common/money/money';
import {
  DocumentSequenceService,
  formatDocumentNumber,
} from '../common/sequences/document-sequence.service';
import { cleanText, toBolivianE164 } from '../common/text/text';
import { Branch } from '../business/entities/branch.entity';
import { PricingService } from '../catalog/products/pricing.service';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Product } from '../catalog/entities/product.entity';
import { envs } from '../config/envs.config';
import { CustomersService } from '../customers/customers.service';
import { StockService } from '../inventory/stock.service';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { RealtimeService } from '../realtime/realtime.service';
import {
  OnlineStoreService,
  type PublicStoreContext,
} from '../store/online-store.service';
import { PublicCatalogService } from '../store/public-catalog.service';
import { PlaceOrderDto } from './dtos/order.dtos';
import { OrderLine } from './entities/order-line.entity';
import { OrderStatusChange } from './entities/order-status-change.entity';
import { Order } from './entities/order.entity';
import { PublicOrderDto, toOrderDto, toPublicOrderDto } from './orders.mappers';

/** Pedidos por hora por celular (ECO-R11). */
const ORDERS_PER_PHONE_PER_HOUR = 5;

export interface PlacedOrderDto {
  id: string;
  number: number;
  displayNumber: string;
  publicToken: string;
  status: Order['status'];
  total: number;
}

/**
 * Pedidos desde la tienda pública (ECO-R3…R7, R11, R12): precios y stock del
 * servidor sin reservar, cliente por celular, número desde 1001 y aviso al
 * POS de la sucursal en tiempo real.
 */
@Injectable()
export class PublicOrdersService {
  constructor(
    @InjectRepository(Order) private readonly orders: Repository<Order>,
    @InjectRepository(OrderLine) private readonly lines: Repository<OrderLine>,
    @InjectRepository(OrderStatusChange)
    private readonly history: Repository<OrderStatusChange>,
    @InjectRepository(Product) private readonly products: Repository<Product>,
    @InjectRepository(ProductVariant)
    private readonly variants: Repository<ProductVariant>,
    @InjectRepository(PaymentMethod)
    private readonly methods: Repository<PaymentMethod>,
    private readonly stores: OnlineStoreService,
    private readonly catalog: PublicCatalogService,
    private readonly pricing: PricingService,
    private readonly stock: StockService,
    private readonly customers: CustomersService,
    private readonly sequences: DocumentSequenceService,
    private readonly realtime: RealtimeService,
    private readonly events: EventEmitter2,
  ) {}

  @Transactional()
  async place(
    slug: string,
    dto: PlaceOrderDto,
    ip: string | undefined,
  ): Promise<PlacedOrderDto> {
    const resolved = await this.stores.resolvePublic(slug);
    const businessId = resolved.business.id;
    const existing = await this.orders.findOne({
      where: { id: dto.id, business_id: businessId },
    });
    if (existing) return this.placed(existing);

    const customer = this.validCustomer(dto);
    await this.assertNotFlooding(businessId, customer.phone);
    const branch = this.branchFor(resolved, dto);
    if (
      !resolved.store.accept_outside_hours &&
      !this.stores.isOpen(branch, resolved.business.timezone)
    ) {
      throw conflict('storeClosed', 'The store is closed right now', {
        branchId: branch.id,
      });
    }
    const method = await this.methods.findOne({
      where: {
        id: dto.paymentMethodId,
        business_id: businessId,
        is_active: true,
        show_online: true,
      },
    });
    if (!method) {
      throw unprocessable(
        'onlinePaymentMethodRequired',
        'Choose one of the store payment methods',
      );
    }
    if (!dto.lines.length) {
      throw unprocessable('orderEmpty', 'Add at least one product');
    }

    const priced = await this.priceLines(businessId, branch.id, dto);
    const subtotal = sumCents(priced.map((l) => l.unitPrice * l.quantity));
    const number = await this.sequences.next(
      businessId,
      'order',
      businessId,
      1001,
    );
    const saved = await this.customers.upsertByPhone(businessId, {
      name: customer.name,
      phone: customer.phone,
      address: customer.address,
    });

    await this.orders.insert({
      id: dto.id,
      business_id: businessId,
      branch_id: branch.id,
      number,
      fulfillment: dto.fulfillment,
      customer_name: customer.name,
      customer_phone_e164: customer.phone,
      delivery_address: customer.address,
      customer_note: customer.note,
      customer_id: saved.id,
      payment_method_id: method.id,
      payment_method_name: method.name,
      payment_method_type: method.type,
      subtotal: fromCents(subtotal),
      delivery_fee: '0.00',
      total: fromCents(subtotal),
      public_token: randomBytes(16).toString('base64url'),
      ip_hash: ip
        ? createHash('sha256')
            .update(`${ip}|${envs.JWT_ACCESS_SECRET}`)
            .digest('hex')
        : null,
    });
    await this.lines.insert(
      priced.map((line, i) => ({
        order_id: dto.id,
        position: i + 1,
        product_id: line.productId,
        variant_id: line.variantId,
        product_name: line.productName,
        variant_label: line.variantLabel,
        unit_price: fromCents(line.unitPrice),
        quantity: line.quantity,
        line_total: fromCents(line.unitPrice * line.quantity),
      })),
    );
    await this.history.insert({
      order_id: dto.id,
      from_status: null,
      to_status: 'new',
      note: null,
    });

    const order = await this.load(dto.id);
    const event: OrderCreatedEvent = {
      businessId,
      branchId: branch.id,
      orderId: order.id,
      displayNumber: toOrderDto(order).displayNumber,
      total: order.total,
      customerName: order.customer_name,
    };
    afterCommit(() => {
      this.realtime.toBranch(branch.id, 'order.created', toOrderDto(order));
      this.events.emit(DOMAIN_EVENTS.orderCreated, event);
    });
    return this.placed(order);
  }

  /** Estado del pedido con el token del cliente (sin cuenta). */
  async status(publicToken: string): Promise<PublicOrderDto> {
    const order = await this.orders.findOne({
      where: { public_token: publicToken },
      relations: { lines: true, history: true, branch: true },
    });
    if (!order) throw notFound('orderNotFound', 'Order not found');
    const [business]: Array<{
      slug: string;
      name: string;
      whatsapp: string | null;
    }> = await this.orders.query(
      `SELECT b.slug, b.name, s.whatsapp FROM businesses b
         LEFT JOIN online_stores s ON s.business_id = b.id WHERE b.id = $1`,
      [order.business_id],
    );
    return toPublicOrderDto(order, {
      slug: business.slug,
      name: business.name,
      whatsapp: business.whatsapp ? business.whatsapp.replace('+', '') : null,
    });
  }

  /** ECO-R5: mismas reglas que el checkout de la web. */
  private validCustomer(dto: PlaceOrderDto) {
    const name = cleanText(dto.customer.name);
    const fields: Record<string, string[]> = {};
    if (name.length < 3) fields['customer.name'] = ['at least 3 characters'];
    const address = dto.customer.address ? cleanText(dto.customer.address) : '';
    if (dto.fulfillment === 'delivery' && address.length < 5) {
      fields['customer.address'] = ['at least 5 characters for delivery'];
    }
    if (Object.keys(fields).length) {
      throw unprocessable('validationFailed', 'Validation failed', { fields });
    }
    const phone = toBolivianE164(dto.customer.phone);
    if (!phone) {
      throw unprocessable('invalidMobileNumber', 'Invalid mobile number');
    }
    return {
      name,
      phone,
      address: address || null,
      note: dto.customer.note ? cleanText(dto.customer.note) || null : null,
    };
  }

  /** Retiro en una sucursal con retiro; envío desde la sucursal que despacha. */
  private branchFor(resolved: PublicStoreContext, dto: PlaceOrderDto): Branch {
    if (dto.fulfillment === 'delivery') {
      const branch = this.catalog.deliveryBranch(resolved);
      if (!branch) {
        throw unprocessable(
          'onlineFulfillmentRequired',
          'This store does not deliver',
        );
      }
      return branch;
    }
    const branch = resolved.branches.find(
      (b) => b.id === dto.branchId && b.pickup_enabled,
    );
    if (!branch) {
      throw unprocessable(
        'onlineFulfillmentRequired',
        'Choose a branch to pick up the order',
      );
    }
    return branch;
  }

  private async assertNotFlooding(businessId: string, phone: string) {
    const recent = await this.orders.count({
      where: {
        business_id: businessId,
        customer_phone_e164: phone,
        created_at: MoreThan(new Date(Date.now() - 3_600_000)),
      },
    });
    if (recent >= ORDERS_PER_PHONE_PER_HOUR) {
      throw new AppError(
        'tooManyRequests',
        HttpStatus.TOO_MANY_REQUESTS,
        'Too many orders from this number; try again later',
      );
    }
  }

  /**
   * ECO-R4: precio vigente de la sucursal (`priceChanged` si el cliente vio
   * otro) y stock disponible, sin reservar.
   */
  private async priceLines(
    businessId: string,
    branchId: string,
    dto: PlaceOrderDto,
  ) {
    const resolved: Array<{
      productId: string;
      variantId: string;
      productName: string;
      variantLabel: string | null;
      quantity: number;
      expected?: number;
    }> = [];
    for (const input of dto.lines) {
      const product = await this.products.findOne({
        where: { id: input.productId, business_id: businessId },
      });
      const variant = product
        ? await this.variants.findOne({
            where: input.variantId
              ? { id: input.variantId, product_id: product.id }
              : { product_id: product.id, is_default: true },
          })
        : null;
      if (
        !product ||
        !variant ||
        !product.is_active ||
        !product.show_online ||
        !variant.is_active
      ) {
        throw notFound('productNotFound', 'Product is not available', {
          productId: input.productId,
          variantId: input.variantId ?? null,
        });
      }
      resolved.push({
        productId: product.id,
        variantId: variant.id,
        productName: product.name,
        variantLabel: variant.is_default ? null : variant.label || null,
        quantity: input.quantity,
        expected: input.expectedUnitPrice,
      });
    }
    const variantIds = resolved.map((l) => l.variantId);
    const prices = await this.pricing.resolveMany(branchId, variantIds);
    const changed = resolved.filter(
      (l) =>
        l.expected !== undefined &&
        toCents(l.expected) !== prices.get(l.variantId),
    );
    if (changed.length) {
      throw conflict('priceChanged', 'Some prices changed', {
        lines: changed.map((l) => ({
          productId: l.productId,
          variantId: l.variantLabel ? l.variantId : null,
          expected: l.expected,
          current: centsToNumber(prices.get(l.variantId)!),
        })),
      });
    }
    const available = await this.stock.quantities(branchId, variantIds);
    const requested = new Map<string, number>();
    for (const line of resolved) {
      requested.set(
        line.variantId,
        (requested.get(line.variantId) ?? 0) + line.quantity,
      );
    }
    const short = [...requested.entries()].filter(
      ([variantId, quantity]) => (available.get(variantId) ?? 0) < quantity,
    );
    if (short.length) {
      throw conflict('insufficientStock', 'Not enough stock', {
        lines: short.map(([variantId, quantity]) => ({
          variantId,
          available: available.get(variantId) ?? 0,
          requested: quantity,
        })),
      });
    }
    return resolved.map((line) => ({
      ...line,
      unitPrice: prices.get(line.variantId)!,
    }));
  }

  private async load(id: string): Promise<Order> {
    return this.orders.findOneOrFail({
      where: { id },
      relations: { lines: true, history: true },
    });
  }

  private placed(order: Order): PlacedOrderDto {
    return {
      id: order.id,
      number: order.number,
      displayNumber: formatDocumentNumber('order', order.number),
      publicToken: order.public_token,
      status: order.status,
      total: centsToNumber(toCents(order.total)),
    };
  }
}
