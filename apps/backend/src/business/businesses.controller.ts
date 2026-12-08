import { Body, Controller, Get, Patch, Post } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { IdempotencyService } from '../common/idempotency/idempotency.service';
import {
  BusinessScoped,
  Ctx,
  CurrentUser,
  Idempotent,
  IdempotencyKey,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { AuthUser, TenantContext } from '../common/tenancy/tenant-context';
import { BusinessDto, BusinessSettingsDto } from './business.mappers';
import { BusinessesService, RegisteredBusinessDto } from './businesses.service';
import {
  RegisterBusinessDto,
  UpdateBusinessDto,
  UpdateBusinessSettingsDto,
} from './dtos/business.dtos';

@ApiTags('business')
@ApiBearerAuth()
@Controller()
export class BusinessesController {
  constructor(
    private readonly businesses: BusinessesService,
    private readonly idempotency: IdempotencyService,
  ) {}

  /** Registro del negocio: el usuario queda como dueño. */
  @Post('businesses')
  @Idempotent()
  register(
    @CurrentUser() user: AuthUser,
    @IdempotencyKey() key: string | undefined,
    @Body() dto: RegisterBusinessDto,
  ): Promise<RegisteredBusinessDto> {
    return this.idempotency.run(
      {
        userId: user.id,
        key,
        method: 'POST',
        path: '/v1/businesses',
        body: dto,
      },
      () => this.businesses.register(user.id, dto),
      (result) => result.business.id,
    );
  }

  @Get('business')
  @BusinessScoped()
  current(@Ctx() ctx: TenantContext): Promise<BusinessDto> {
    return this.businesses.getCurrent(ctx);
  }

  @Patch('business')
  @BusinessScoped()
  @RequirePermission('business.update')
  update(
    @Ctx() ctx: TenantContext,
    @Body() dto: UpdateBusinessDto,
  ): Promise<BusinessDto> {
    return this.businesses.update(ctx, dto);
  }

  @Get('business/settings')
  @BusinessScoped()
  settings(@Ctx() ctx: TenantContext): Promise<BusinessSettingsDto> {
    return this.businesses.getSettings(ctx);
  }

  @Patch('business/settings')
  @BusinessScoped()
  @RequirePermission('business.settings')
  updateSettings(
    @Ctx() ctx: TenantContext,
    @Body() dto: UpdateBusinessSettingsDto,
  ): Promise<BusinessSettingsDto> {
    return this.businesses.updateSettings(ctx, dto);
  }
}
