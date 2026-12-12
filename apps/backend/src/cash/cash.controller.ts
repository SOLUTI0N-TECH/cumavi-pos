import {
  Body,
  Controller,
  Get,
  Param,
  ParseUUIDPipe,
  Post,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import type { CursorPage } from '../common/dtos/cursor';
import { IdempotencyService } from '../common/idempotency/idempotency.service';
import { FastifyMultipartInterceptor } from '../common/interceptors/fastify-multipart.interceptor';
import {
  BranchScoped,
  BusinessScoped,
  Ctx,
  Idempotent,
  IdempotencyKey,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { BufferedFile, FileDto, MAX_IMAGE_BYTES } from '../files/files.service';
import { CashMovementsService } from './cash-movements.service';
import { CashSessionsService, CashSummaryDto } from './cash-sessions.service';
import { CashMovementDto, CashSessionDto } from './cash.mappers';
import {
  CloseCashSessionDto,
  CreateCashMovementDto,
  ListCashSessionsQuery,
  OpenCashSessionDto,
} from './dtos/cash.dtos';

type UploadRequest = FastifyRequest & { incomingFile?: BufferedFile };

/** Caja de la sucursal activa (docs/modulos/caja.md §7). */
@ApiTags('cash')
@Controller()
@BusinessScoped()
@BranchScoped()
export class CashController {
  constructor(
    private readonly sessions: CashSessionsService,
    private readonly movements: CashMovementsService,
    private readonly idempotency: IdempotencyService,
  ) {}

  @Get('cash-registers/:id/current-session')
  @RequirePermission('cash.open')
  current(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CashSessionDto | null> {
    return this.sessions.current(ctx, id);
  }

  @Post('cash-sessions')
  @Idempotent()
  @RequirePermission('cash.open')
  open(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Body() dto: OpenCashSessionDto,
  ): Promise<CashSessionDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: '/v1/cash-sessions',
        body: dto,
      },
      () => this.sessions.open(ctx, dto),
      () => dto.id,
    );
  }

  @Get('cash-sessions')
  @RequirePermission('cash.view_all_sessions')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListCashSessionsQuery,
  ): Promise<CursorPage<CashSessionDto>> {
    return this.sessions.list(ctx, query);
  }

  /** Quien la abrió o quien tiene `cash.view_all_sessions`. */
  @Get('cash-sessions/:id')
  get(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CashSessionDto> {
    return this.sessions.get(ctx, id);
  }

  @Get('cash-sessions/:id/summary')
  @RequirePermission('cash.close')
  summary(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CashSummaryDto> {
    return this.sessions.summary(ctx, id);
  }

  @Post('cash-sessions/:id/close')
  @Idempotent()
  @RequirePermission('cash.close')
  close(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CloseCashSessionDto,
  ): Promise<CashSessionDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/cash-sessions/${id}/close`,
        body: dto,
      },
      () => this.sessions.close(ctx, id, dto),
      () => id,
    );
  }

  /** Foto del comprobante; el movimiento la referencia con `photoFileId`. */
  @Post('cash-movements/photos')
  @RequirePermission('cash.movement')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FastifyMultipartInterceptor({ fileSize: MAX_IMAGE_BYTES }))
  uploadPhoto(
    @Ctx() ctx: TenantContext,
    @Req() request: UploadRequest,
  ): Promise<FileDto> {
    return this.movements.uploadPhoto(ctx, request.incomingFile);
  }

  @Post('cash-sessions/:id/movements')
  @Idempotent()
  @RequirePermission('cash.movement')
  createMovement(
    @Ctx() ctx: TenantContext,
    @IdempotencyKey() key: string | undefined,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: CreateCashMovementDto,
  ): Promise<CashMovementDto> {
    return this.idempotency.run(
      {
        userId: ctx.userId,
        key,
        method: 'POST',
        path: `/v1/cash-sessions/${id}/movements`,
        body: dto,
      },
      () => this.movements.create(ctx, id, dto),
      () => dto.id,
    );
  }

  @Get('cash-sessions/:id/movements')
  @RequirePermission('cash.movement')
  listMovements(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<CashMovementDto[]> {
    return this.movements.list(ctx, id);
  }
}
