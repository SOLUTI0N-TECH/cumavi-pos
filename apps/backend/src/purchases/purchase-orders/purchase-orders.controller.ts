import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { CursorPage } from '../../common/dtos/cursor';
import { IdempotencyService } from '../../common/idempotency/idempotency.service';
import {
  BranchScoped,
  BusinessScoped,
  Ctx,
  Idempotent,
  IdempotencyKey,
  RequirePermission,
} from '../../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../../common/tenancy/tenant-context';
import {
  CancelPurchaseDto,
  CreatePurchaseOrderDto,
  ListPurchaseOrdersQuery,
  PayablesQuery,
  PayPurchaseDto,
  PurchaseOrderInputDto,
  ReceivePurchaseDto,
} from './dtos/purchase-order.dtos';
import {
  PurchaseOrderDto,
  PurchaseOrderSummaryDto,
  PurchaseOrdersService,
} from './purchase-orders.service';
import {
  PayablesDto,
  PurchasePaymentsService,
} from './purchase-payments.service';

/**
 * Órdenes de compra (docs/modulos/compras.md §7). La sucursal destino va en
 * el body; solo recibir exige estar en ella (`x-branch-id`).
 */
@ApiTags('purchases')
@Controller('purchase-orders')
@BusinessScoped()
export class PurchaseOrdersController {
  constructor(
    private readonly orders: PurchaseOrdersService,
    private readonly payments: PurchasePaymentsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('purchase.view')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListPurchaseOrdersQuery,
  ): Promise<CursorPage<PurchaseOrderSummaryDto>> {
    return this.orders.list(ctx, query);
  }

  @Post()
  @Idempotent()
  @RequirePermission('purchase.create')
  create(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Body() dto: CreatePurchaseOrderDto,
  ): Promise<PurchaseOrderDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: '/v1/purchase-orders',
        body: dto,
      },
      () => this.orders.create(ctx, dto),
      () => dto.id,
    );
  }

  @Get(':id')
  @RequirePermission('purchase.view')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PurchaseOrderDto> {
    return this.orders.get(ctx, id);
  }

  @Put(':id')
  @RequirePermission('purchase.create')
  replace(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PurchaseOrderInputDto,
  ): Promise<PurchaseOrderDto> {
    return this.orders.replace(ctx, id, dto);
  }

  @Post(':id/confirm')
  @HttpCode(200)
  @Idempotent()
  @RequirePermission('purchase.confirm')
  confirm(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<PurchaseOrderDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/purchase-orders/${id}/confirm`,
        body: {},
      },
      () => this.orders.confirm(ctx, id),
      () => id,
    );
  }

  @Post(':id/receipts')
  @HttpCode(200)
  @Idempotent()
  @BranchScoped()
  @RequirePermission('purchase.receive')
  receive(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceivePurchaseDto,
  ): Promise<PurchaseOrderDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/purchase-orders/${id}/receipts`,
        body: dto,
      },
      () => this.orders.receive(ctx, id, dto),
      () => dto.id,
    );
  }

  @Post(':id/cancel')
  @HttpCode(200)
  @Idempotent()
  @RequirePermission('purchase.cancel')
  cancel(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelPurchaseDto,
  ): Promise<PurchaseOrderDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/purchase-orders/${id}/cancel`,
        body: dto,
      },
      () => this.orders.cancel(ctx, id, dto),
      () => id,
    );
  }

  /** Abono al proveedor; con `fromCashSessionId`, sale de esa caja. */
  @Post(':id/payments')
  @HttpCode(200)
  @Idempotent()
  @RequirePermission('purchase.pay')
  pay(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: PayPurchaseDto,
  ): Promise<PurchaseOrderDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/purchase-orders/${id}/payments`,
        body: dto,
      },
      () => this.payments.pay(ctx, id, dto),
      () => id,
    );
  }
}

/** Cuentas por pagar a proveedores (compras.md §7). */
@ApiTags('purchases')
@Controller('payables')
@BusinessScoped()
export class PayablesController {
  constructor(private readonly payments: PurchasePaymentsService) {}

  @Get()
  @RequirePermission('purchase.view')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: PayablesQuery,
  ): Promise<PayablesDto> {
    return this.payments.payables(ctx, query);
  }
}
