import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
  Query,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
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
  CreateStockMovementsDto,
  CreateTransferDto,
  ListStockMovementsQuery,
  ListTransfersQuery,
  ReceiveTransferDto,
  ReorderQuery,
  SetMinStockDto,
  StockQuery,
} from './dtos/inventory.dtos';
import {
  type MinStockDto,
  type ReorderListDto,
  StockAlertsService,
} from './stock-alerts.service';
import { StockMovementsService } from './stock-movements.service';
import { StockMovementDto } from './stock.mappers';
import { StockQueriesService } from './stock-queries.service';
import { TransferDto, TransfersService } from './transfers.service';

/** Inventario de la sucursal activa (docs/modulos/inventario.md §7). */
@ApiTags('inventory')
@Controller()
@BusinessScoped()
@BranchScoped()
export class InventoryController {
  constructor(
    private readonly movements: StockMovementsService,
    private readonly transfers: TransfersService,
    private readonly queries: StockQueriesService,
    private readonly alerts: StockAlertsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Ingreso de mercadería (`stock.receive`) o ajuste (`stock.adjust`). */
  @Post('stock-movements')
  @Idempotent()
  @RequireAnyPermission('stock.receive', 'stock.adjust')
  record(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Body() dto: CreateStockMovementsDto,
  ): Promise<StockMovementDto[]> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: '/v1/stock-movements',
        body: dto,
      },
      () => this.movements.record(ctx, dto),
      () => dto.id,
    );
  }

  @Get('stock-movements')
  @RequirePermission('stock.movements_view')
  history(@Ctx() ctx: TenantContext, @Query() query: ListStockMovementsQuery) {
    return this.movements.list(ctx, query);
  }

  /** Stock de esas variantes en cada sucursal activa del negocio. */
  @Get('stock')
  @RequirePermission('stock.view_all_branches')
  stockByBranch(@Ctx() ctx: TenantContext, @Query() query: StockQuery) {
    return this.queries.byBranch(ctx, query.variantIds);
  }

  /** Mínimo por variante en la sucursal activa (INV-R10). */
  @Patch('stock/min')
  @RequirePermission('stock.adjust')
  setMinimums(
    @Ctx() ctx: TenantContext,
    @Body() dto: SetMinStockDto,
  ): Promise<MinStockDto[]> {
    return this.alerts.setMinimums(ctx, dto);
  }

  /** Lista de reposición de la sucursal activa, por último proveedor. */
  @Get('stock/reorder')
  @RequireAnyPermission('stock.adjust', 'purchase.create')
  reorder(
    @Ctx() ctx: TenantContext,
    @Query() query: ReorderQuery,
  ): Promise<ReorderListDto> {
    return this.alerts.reorder(ctx, query);
  }

  @Post('stock-transfers')
  @Idempotent()
  @RequirePermission('stock.transfer_send')
  createTransfer(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Body() dto: CreateTransferDto,
  ): Promise<TransferDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: '/v1/stock-transfers',
        body: dto,
      },
      () => this.transfers.create(ctx, dto),
      () => dto.id,
    );
  }

  @Get('stock-transfers')
  @RequirePermission('stock.movements_view')
  listTransfers(
    @Ctx() ctx: TenantContext,
    @Query() query: ListTransfersQuery,
  ): Promise<TransferDto[]> {
    return this.transfers.list(ctx, query);
  }

  @Get('stock-transfers/:id')
  @RequirePermission('stock.movements_view')
  getTransfer(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransferDto> {
    return this.transfers.get(ctx, id);
  }

  @Post('stock-transfers/:id/send')
  @HttpCode(200)
  @RequirePermission('stock.transfer_send')
  send(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransferDto> {
    return this.transfers.send(ctx, id);
  }

  @Post('stock-transfers/:id/receive')
  @HttpCode(200)
  @RequirePermission('stock.transfer_receive')
  receive(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: ReceiveTransferDto,
  ): Promise<TransferDto> {
    return this.transfers.receive(ctx, id, dto);
  }

  @Post('stock-transfers/:id/cancel')
  @HttpCode(200)
  @RequirePermission('stock.transfer_send')
  cancel(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<TransferDto> {
    return this.transfers.cancel(ctx, id);
  }
}
