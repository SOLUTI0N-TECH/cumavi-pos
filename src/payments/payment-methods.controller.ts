import {
  Body,
  Controller,
  Get,
  HttpCode,
  Param,
  ParseBoolPipe,
  ParseUUIDPipe,
  Patch,
  Post,
  Put,
  Query,
  Req,
  UseInterceptors,
} from '@nestjs/common';
import { ApiConsumes, ApiQuery, ApiTags } from '@nestjs/swagger';
import type { FastifyRequest } from 'fastify';
import { FastifyMultipartInterceptor } from '../common/interceptors/fastify-multipart.interceptor';
import {
  BusinessScoped,
  Ctx,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { BufferedFile, MAX_IMAGE_BYTES } from '../files/files.service';
import {
  CreatePaymentMethodDto,
  ReorderPaymentMethodsDto,
  UpdatePaymentMethodDto,
} from './dtos/payment-method.dtos';
import { PaymentMethodDto } from './payment-methods.mappers';
import { PaymentMethodsService } from './payment-methods.service';

type UploadRequest = FastifyRequest & { incomingFile?: BufferedFile };

/** docs/modulos/metodos-de-pago.md §7. */
@ApiTags('payment-methods')
@Controller('payment-methods')
@BusinessScoped()
export class PaymentMethodsController {
  constructor(private readonly methods: PaymentMethodsService) {}

  /** Cualquier miembro: el checkout los necesita. */
  @Get()
  @ApiQuery({ name: 'includeInactive', required: false, type: Boolean })
  list(
    @Ctx() ctx: TenantContext,
    @Query('includeInactive', new ParseBoolPipe({ optional: true }))
    includeInactive?: boolean,
  ): Promise<PaymentMethodDto[]> {
    return this.methods.list(ctx, includeInactive ?? false);
  }

  @Post()
  @RequirePermission('payment_method.manage')
  create(
    @Ctx() ctx: TenantContext,
    @Body() dto: CreatePaymentMethodDto,
  ): Promise<PaymentMethodDto> {
    return this.methods.create(ctx, dto);
  }

  /** Va antes de `:id` para que "order" no se tome como id. */
  @Put('order')
  @HttpCode(204)
  @RequirePermission('payment_method.manage')
  reorder(
    @Ctx() ctx: TenantContext,
    @Body() dto: ReorderPaymentMethodsDto,
  ): Promise<void> {
    return this.methods.reorder(ctx, dto.ids);
  }

  @Patch(':id')
  @RequirePermission('payment_method.manage')
  update(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdatePaymentMethodDto,
  ): Promise<PaymentMethodDto> {
    return this.methods.update(ctx, id, dto);
  }

  @Post(':id/qr')
  @RequirePermission('payment_method.manage')
  @ApiConsumes('multipart/form-data')
  @UseInterceptors(FastifyMultipartInterceptor({ fileSize: MAX_IMAGE_BYTES }))
  uploadQr(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Req() request: UploadRequest,
  ): Promise<PaymentMethodDto> {
    return this.methods.uploadQr(ctx, id, request.incomingFile);
  }
}
