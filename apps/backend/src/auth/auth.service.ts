import { Injectable } from '@nestjs/common';
import { isEmail } from 'class-validator';
import {
  locked,
  unauthorized,
  unprocessable,
} from '../common/errors/app-error';
import { AuditService } from '../common/audit/audit.service';
import { normalizeEmail } from '../common/text/text';
import type { AuthUser } from '../common/tenancy/tenant-context';
import {
  MembershipsService,
  MembershipSummaryDto,
} from '../team/memberships.service';
import { DevicesService } from '../users/devices.service';
import { DeviceDto } from '../users/dtos/device.dto';
import { User } from '../users/entities/user.entity';
import { UserDto, UsersService } from '../users/users.service';
import { ChangePasswordDto, LoginDto, RegisterDto } from './dtos/auth.dtos';
import { PasswordService } from './password.service';
import { ClientMeta, IssuedTokens, TokenService } from './token.service';

export interface SessionDto extends Omit<IssuedTokens, 'sessionId'> {
  user: UserDto;
  memberships: MembershipSummaryDto[];
}

/** Fallos seguidos antes de bloquear la cuenta, y por cuánto tiempo. */
export const MAX_FAILED_LOGINS = 5;
export const LOCK_MINUTES = 15;

@Injectable()
export class AuthService {
  constructor(
    private readonly users: UsersService,
    private readonly devices: DevicesService,
    private readonly memberships: MembershipsService,
    private readonly tokens: TokenService,
    private readonly passwords: PasswordService,
    private readonly audit: AuditService,
  ) {}

  /** `POST /auth/register`: cuenta nueva (todavía sin negocio). */
  async register(dto: RegisterDto, meta: ClientMeta): Promise<SessionDto> {
    const email = normalizeEmail(dto.email);
    if (!isEmail(email)) {
      throw unprocessable('invalidEmail', 'Invalid email');
    }
    this.passwords.assertPolicy(dto.password);
    const user = await this.users.createWithPassword({
      displayName: dto.displayName,
      email,
      phone: dto.phone,
      passwordHash: await this.passwords.hash(dto.password),
    });
    await this.users.registerSuccessfulLogin(user.id);
    return this.startSession(user, dto.device, meta);
  }

  /**
   * `POST /auth/login`. Correo inexistente y contraseña mala responden lo
   * mismo (`invalidCredentials`) y tardan lo mismo. 5 fallos seguidos
   * bloquean la cuenta 15 minutos.
   */
  async login(dto: LoginDto, meta: ClientMeta): Promise<SessionDto> {
    const user = await this.users.findByEmailWithPassword(dto.email);
    if (!user) {
      await this.passwords.verifyDummy(dto.password);
      throw this.invalidCredentials();
    }
    if (user.locked_until && user.locked_until > new Date()) {
      throw this.accountLocked(user.locked_until);
    }

    if (!(await this.passwords.verify(dto.password, user.password_hash))) {
      const lockedUntil = await this.users.registerFailedLogin(
        user.id,
        MAX_FAILED_LOGINS,
        LOCK_MINUTES,
      );
      if (lockedUntil) {
        await this.audit.log({
          userId: user.id,
          action: 'auth.account_locked',
          entity: 'user',
          entityId: user.id,
          ip: meta.ip ?? null,
        });
        throw this.accountLocked(lockedUntil);
      }
      throw this.invalidCredentials();
    }

    if (!user.is_active) {
      throw unauthorized('userInactive', 'User is not active');
    }
    await this.users.registerSuccessfulLogin(user.id);
    return this.startSession(user, dto.device, meta);
  }

  async refresh(refreshToken: string, meta: ClientMeta): Promise<SessionDto> {
    const rotated = await this.tokens.rotate(refreshToken, meta);
    if (!(await this.users.isActive(rotated.userId))) {
      await this.tokens.revokeFamily(rotated.sessionId, 'user_inactive');
      throw unauthorized('userInactive', 'User is not active');
    }
    const user = await this.users.findById(rotated.userId);
    return this.toSession(rotated, user);
  }

  async signOut(authUser: AuthUser): Promise<void> {
    const deviceId = await this.tokens.deviceOfFamily(authUser.sessionId);
    await this.tokens.revokeFamily(authUser.sessionId, 'sign_out');
    if (deviceId) {
      await this.devices.deactivate(deviceId);
    }
  }

  /**
   * `PUT /me/password`. Cierra todas las sesiones del usuario (también en
   * otros celulares) y devuelve una nueva para este dispositivo.
   */
  async changePassword(
    authUser: AuthUser,
    dto: ChangePasswordDto,
    meta: ClientMeta,
  ): Promise<SessionDto> {
    const current = await this.users.findPasswordHash(authUser.id);
    if (!(await this.passwords.verify(dto.currentPassword, current))) {
      throw unprocessable(
        'currentPasswordInvalid',
        'Current password is not correct',
      );
    }
    this.passwords.assertPolicy(dto.newPassword);

    const deviceId = await this.tokens.deviceOfFamily(authUser.sessionId);
    await this.users.setPassword(
      authUser.id,
      await this.passwords.hash(dto.newPassword),
      { temporary: false },
    );
    await this.tokens.revokeAllForUser(authUser.id, 'password_changed');
    await this.audit.log({
      userId: authUser.id,
      action: 'auth.password_changed',
      entity: 'user',
      entityId: authUser.id,
    });

    const user = await this.users.findById(authUser.id);
    const tokens = await this.tokens.issue(user.id, { ...meta, deviceId });
    return this.toSession(tokens, user);
  }

  /**
   * Pone una contraseña temporal (reset del superadmin; en B8 también del
   * dueño a su personal) y cierra todas las sesiones. La temporal se devuelve
   * una sola vez y el usuario debe cambiarla al entrar.
   */
  async resetPassword(
    userId: string,
    by: { userId: string; businessId?: string | null },
  ): Promise<{ temporaryPassword: string }> {
    await this.users.findById(userId);
    const temporaryPassword = this.passwords.temporary();
    await this.users.setPassword(
      userId,
      await this.passwords.hash(temporaryPassword),
      { temporary: true },
    );
    await this.tokens.revokeAllForUser(userId, 'password_reset');
    await this.audit.log({
      userId: by.userId,
      businessId: by.businessId ?? null,
      action: 'auth.password_reset',
      entity: 'user',
      entityId: userId,
    });
    return { temporaryPassword };
  }

  private invalidCredentials() {
    return unauthorized('invalidCredentials', 'Invalid email or password');
  }

  private accountLocked(until: Date) {
    return locked('accountLocked', 'Too many failed attempts', {
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((until.getTime() - Date.now()) / 1000),
      ),
    });
  }

  /** Tokens nuevos para [user] en este dispositivo (login, cambio por PIN). */
  async startSession(
    user: User,
    device: DeviceDto | undefined,
    meta: ClientMeta,
  ): Promise<SessionDto> {
    const registered = device
      ? await this.devices.upsert(user.id, device)
      : null;
    const tokens = await this.tokens.issue(user.id, {
      ...meta,
      deviceId: registered?.id ?? null,
    });
    return this.toSession(tokens, user);
  }

  private async toSession(
    tokens: IssuedTokens,
    user: User,
  ): Promise<SessionDto> {
    return {
      accessToken: tokens.accessToken,
      accessTokenExpiresIn: tokens.accessTokenExpiresIn,
      refreshToken: tokens.refreshToken,
      refreshTokenExpiresAt: tokens.refreshTokenExpiresAt,
      user: await this.users.toDto(user),
      memberships: await this.memberships.listForUser(user.id),
    };
  }
}
