import { Body, Controller, HttpCode, Post, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import { CurrentUser, Public } from '../common/tenancy/tenancy.decorators';
import type { AuthUser } from '../common/tenancy/tenant-context';
import { AuthService, SessionDto } from './auth.service';
import { DevLoginDto, FirebaseLoginDto, RefreshDto } from './dtos/auth.dtos';
import type { ClientMeta } from './token.service';

const AUTH_THROTTLE = { default: { limit: 20, ttl: 60_000 } };

const metaOf = (request: FastifyRequest): ClientMeta => ({
  ip: request.ip,
  userAgent: request.headers['user-agent'] ?? null,
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** ID token de Firebase (SMS o Google) → tokens propios + membresías. */
  @Post('firebase')
  @Public()
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  firebase(
    @Body() dto: FirebaseLoginDto,
    @Req() request: FastifyRequest,
  ): Promise<SessionDto> {
    return this.auth.loginWithFirebase(dto, metaOf(request));
  }

  /** Solo desarrollo y pruebas: entra con un celular, sin Firebase. */
  @Post('dev')
  @Public()
  @HttpCode(200)
  dev(
    @Body() dto: DevLoginDto,
    @Req() request: FastifyRequest,
  ): Promise<SessionDto> {
    return this.auth.loginDev(dto, metaOf(request));
  }

  /** Rota el refresh token (el anterior queda inválido). */
  @Post('refresh')
  @Public()
  @HttpCode(200)
  @Throttle(AUTH_THROTTLE)
  refresh(
    @Body() dto: RefreshDto,
    @Req() request: FastifyRequest,
  ): Promise<SessionDto> {
    return this.auth.refresh(dto.refreshToken, metaOf(request));
  }

  @Post('sign-out')
  @ApiBearerAuth()
  @HttpCode(204)
  signOut(@CurrentUser() user: AuthUser): Promise<void> {
    return this.auth.signOut(user);
  }
}
