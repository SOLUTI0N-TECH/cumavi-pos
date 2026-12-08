import {
  Body,
  Controller,
  Get,
  HttpCode,
  Ip,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { CursorPage } from '../common/dtos/cursor';
import { IdempotencyService } from '../common/idempotency/idempotency.service';
import {
  BranchScoped,
  BusinessScoped,
  Ctx,
  Idempotent,
  IdempotencyKey,
  Public,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import {
  ChangeOrderStatusDto,
  CheckoutOrderDto,
  EditOrderDto,
  ListOrdersQuery,
  PlaceOrderDto,
} from './dtos/order.dtos';
import { OrderDto, PublicOrderDto } from './orders.mappers';
import { OrdersService } from './orders.service';
import { PlacedOrderDto, PublicOrdersService } from './public-orders.service';

/** Bandeja de pedidos de la sucursal activa (ecommerce.md §7). */
@ApiTags('orders')
@Controller('orders')
@BusinessScoped()
@BranchScoped()
export class OrdersController {
  constructor(
    private readonly orders: OrdersService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get()
  @RequirePermission('order.view')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListOrdersQuery,
  ): Promise<CursorPage<OrderDto>> {
    return this.orders.list(ctx, query);
  }

  @Get(':id')
  @RequirePermission('order.view')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<OrderDto> {
    return this.orders.get(ctx, id);
  }

  @Patch(':id')
  @RequirePermission('order.manage')
  edit(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: EditOrderDto,
  ): Promise<OrderDto> {
    return this.orders.edit(ctx, id, dto);
  }

  @Post(':id/status')
  @HttpCode(200)
  @RequirePermission('order.manage')
  changeStatus(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ChangeOrderStatusDto,
  ): Promise<OrderDto> {
    return this.orders.changeStatus(ctx, id, dto);
  }

  @Post(':id/checkout')
  @HttpCode(200)
  @Idempotent()
  @RequirePermission('order.convert', 'sale.create')
  checkout(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CheckoutOrderDto,
  ) {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/orders/${id}/checkout`,
        body: dto,
      },
      () => this.orders.checkout(ctx, id, dto),
      () => id,
    );
  }
}

/** Pedidos desde la web, sin cuenta (ECO-R11: límite por IP y por celular). */
@ApiTags('public')
@Controller('public')
@Public()
export class PublicOrdersController {
  constructor(private readonly orders: PublicOrdersService) {}

  @Post('stores/:slug/orders')
  @Throttle({ default: { limit: 5, ttl: 3_600_000 } })
  place(
    @Param('slug') slug: string,
    @Body() dto: PlaceOrderDto,
    @Ip() ip: string,
  ): Promise<PlacedOrderDto> {
    return this.orders.place(slug, dto, ip);
  }

  @Get('orders/:publicToken')
  @Throttle({ default: { limit: 60, ttl: 60_000 } })
  status(@Param('publicToken') publicToken: string): Promise<PublicOrderDto> {
    return this.orders.status(publicToken);
  }
}
