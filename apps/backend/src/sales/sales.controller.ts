import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import type { CursorPage } from '../common/dtos/cursor';
import { IdempotencyService } from '../common/idempotency/idempotency.service';
import {
  BranchScoped,
  BusinessScoped,
  Ctx,
  Idempotent,
  IdempotencyKey,
  RequireAnyPermission,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import {
  CancelSaleDto,
  CreateReturnDto,
  CreateSaleDto,
  CustomerSalesQuery,
  ListReturnsQuery,
  ListSalesQuery,
  QuoteSaleDto,
  SalesSummaryQuery,
} from './dtos/sale.dtos';
import { SaleCorrectionsService } from './sale-corrections.service';
import { SaleDto, SaleReturnDto } from './sales.mappers';
import {
  ReceiptDto,
  SalesQueriesService,
  SalesSummaryDto,
} from './sales-queries.service';
import { CustomersService } from '../customers/customers.service';
import { SaleQuoteDto, SalesService } from './sales.service';

/** Ventas de la sucursal activa (docs/modulos/ventas.md §7). */
@ApiTags('sales')
@Controller()
@BusinessScoped()
@BranchScoped()
export class SalesController {
  constructor(
    private readonly sales: SalesService,
    private readonly corrections: SaleCorrectionsService,
    private readonly queries: SalesQueriesService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Post('sales/quote')
  @HttpCode(200)
  @RequirePermission('sale.create')
  quote(
    @Ctx() ctx: TenantContext,
    @Body() dto: QuoteSaleDto,
  ): Promise<SaleQuoteDto> {
    return this.sales.quote(ctx, dto);
  }

  @Post('sales')
  @Idempotent()
  @RequirePermission('sale.create')
  create(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Body() dto: CreateSaleDto,
  ): Promise<SaleDto> {
    return this.idempotency.run(
      { userId: ctx.userId, key, method: 'POST', path: '/v1/sales', body: dto },
      () => this.sales.create(ctx, dto),
      () => dto.id,
    );
  }

  @Get('sales')
  @RequireAnyPermission('sale.view_own', 'sale.view_all')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListSalesQuery,
  ): Promise<CursorPage<SaleDto>> {
    return this.queries.list(ctx, query);
  }

  /** Rutas fijas antes de `sales/:id`. */
  @Get('sales/summary')
  @RequireAnyPermission('sale.view_own', 'sale.view_all')
  summary(
    @Ctx() ctx: TenantContext,
    @Query() query: SalesSummaryQuery,
  ): Promise<SalesSummaryDto> {
    return this.queries.summary(ctx, query);
  }

  @Get('sales/:id')
  @RequireAnyPermission('sale.view_own', 'sale.view_all')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<SaleDto> {
    return this.queries.get(ctx, id);
  }

  @Get('sales/:id/receipt')
  @RequireAnyPermission('sale.view_own', 'sale.view_all')
  receipt(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<ReceiptDto> {
    return this.queries.receipt(ctx, id);
  }

  @Post('sales/:id/cancel')
  @HttpCode(200)
  @Idempotent()
  @RequirePermission('sale.cancel')
  cancel(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CancelSaleDto,
  ): Promise<SaleDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/sales/${id}/cancel`,
        body: dto,
      },
      () => this.corrections.cancel(ctx, id, dto.reason),
      () => id,
    );
  }

  @Post('sales/:id/returns')
  @Idempotent()
  @RequirePermission('sale.return')
  createReturn(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateReturnDto,
  ): Promise<{ return: SaleReturnDto; sale: SaleDto }> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/sales/${id}/returns`,
        body: dto,
      },
      () => this.corrections.createReturn(ctx, id, dto),
      () => dto.id,
    );
  }

  @Get('returns')
  @RequirePermission('sale.view_all')
  listReturns(@Ctx() ctx: TenantContext, @Query() query: ListReturnsQuery) {
    return this.queries.listReturns(ctx, query);
  }
}

/**
 * Historial de compras de un cliente en todas las sucursales
 * (docs/modulos/clientes.md §7). Vive aquí porque ventas ya depende de
 * clientes.
 */
@ApiTags('customers')
@Controller('customers')
@BusinessScoped()
export class CustomerSalesController {
  constructor(
    private readonly customers: CustomersService,
    private readonly queries: SalesQueriesService,
  ) {}

  @Get(':id/sales')
  @RequirePermission('customer.view', 'sale.view_all')
  async list(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Query() query: CustomerSalesQuery,
  ): Promise<CursorPage<SaleDto>> {
    await this.customers.findOwned(ctx, id);
    return this.queries.listByCustomer(ctx, id, query);
  }
}
