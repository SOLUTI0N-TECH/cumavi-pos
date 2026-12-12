import { Body, Controller, HttpCode, Post, Put, Req } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import { Throttle } from '@nestjs/throttler';
import type { FastifyRequest } from 'fastify';
import { CurrentUser, Public } from '../common/tenancy/tenancy.decorators';
import type { AuthUser } from '../common/tenancy/tenant-context';
import { AuthService, SessionDto } from './auth.service';
import {
  ChangePasswordDto,
  LoginDto,
  RefreshDto,
  RegisterDto,
} from './dtos/auth.dtos';
import type { ClientMeta } from './token.service';

const AUTH_THROTTLE = { default: { limit: 20, ttl: 60_000 } };
const CREDENTIALS_THROTTLE = { default: { limit: 10, ttl: 60_000 } };

const metaOf = (request: FastifyRequest): ClientMeta => ({
  ip: request.ip,
  userAgent: request.headers['user-agent'] ?? null,
});

@ApiTags('auth')
@Controller('auth')
export class AuthController {
  constructor(private readonly auth: AuthService) {}

  /** Crea la cuenta con correo y contraseña y abre sesión (sin negocio). */
  @Post('register')
  @Public()
  @HttpCode(201)
  @Throttle(CREDENTIALS_THROTTLE)
  register(
    @Body() dto: RegisterDto,
    @Req() request: FastifyRequest,
  ): Promise<SessionDto> {
    return this.auth.register(dto, metaOf(request));
  }

  /** Correo y contraseña → tokens + membresías. */
  @Post('login')
  @Public()
  @HttpCode(200)
  @Throttle(CREDENTIALS_THROTTLE)
  login(
    @Body() dto: LoginDto,
    @Req() request: FastifyRequest,
  ): Promise<SessionDto> {
    return this.auth.login(dto, metaOf(request));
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

/** `PUT /me/password` (vive aquí porque necesita los tokens). */
@ApiTags('me')
@ApiBearerAuth()
@Controller('me')
export class MePasswordController {
  constructor(private readonly auth: AuthService) {}

  /**
   * Cambia la contraseña: cierra todas las sesiones (en todos los
   * dispositivos) y devuelve una nueva para este.
   */
  @Put('password')
  @Throttle(CREDENTIALS_THROTTLE)
  changePassword(
    @CurrentUser() user: AuthUser,
    @Body() dto: ChangePasswordDto,
    @Req() request: FastifyRequest,
  ): Promise<SessionDto> {
    return this.auth.changePassword(user, dto, metaOf(request));
  }
}
