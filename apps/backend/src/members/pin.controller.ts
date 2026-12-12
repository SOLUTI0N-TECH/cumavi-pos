import {
  Body,
  Controller,
  Delete,
  Get,
  Headers,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Post,
  Put,
  Req,
} from '@nestjs/common';
import { ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import { isUUID } from 'class-validator';
import type { FastifyRequest } from 'fastify';
import type { SessionDto } from '../auth/auth.service';
import {
  BusinessScoped,
  Ctx,
  CurrentUser,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import {
  type AuthUser,
  BRANCH_HEADER,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { PinSwitchDto, SetPinDto } from './dtos/pin.dtos';
import { PinService, PinUserDto } from './pin.service';

// Por IP (una tienda comparte red); el bloqueo real es por membresía.
const PIN_THROTTLE = { default: { limit: 20, ttl: 60_000 } };

/** PIN de cambio rápido de usuario (docs/modulos/usuarios.md §7). */
@ApiTags('team')
@Controller()
export class PinController {
  constructor(private readonly pins: PinService) {}

  @Put('me/memberships/:id/pin')
  @HttpCode(204)
  @Throttle(PIN_THROTTLE)
  setPin(
    @CurrentUser() user: AuthUser,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: SetPinDto,
  ): Promise<void> {
    return this.pins.setPin(user, id, dto);
  }

  @Delete('members/:id/pin')
  @HttpCode(204)
  @BusinessScoped()
  @RequirePermission('member.update')
  clearPin(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.pins.clearPin(ctx, id);
  }

  /** A quién se puede cambiar en este celular (con `x-branch-id`, solo
   * quien entra a esa sucursal). */
  @Get('auth/pin-switch/users')
  @BusinessScoped()
  users(
    @Ctx() ctx: TenantContext,
    @Headers(BRANCH_HEADER) branchId?: string,
  ): Promise<PinUserDto[]> {
    return this.pins.candidates(
      ctx,
      branchId && isUUID(branchId) ? branchId : undefined,
    );
  }

  @Post('auth/pin-switch')
  @HttpCode(200)
  @BusinessScoped()
  @Throttle(PIN_THROTTLE)
  switch(
    @Ctx() ctx: TenantContext,
    @CurrentUser() user: AuthUser,
    @Body() dto: PinSwitchDto,
    @Req() request: FastifyRequest,
  ): Promise<SessionDto> {
    return this.pins.switch(ctx, user, dto, {
      ip: request.ip,
      userAgent: request.headers['user-agent'] ?? null,
    });
  }
}
