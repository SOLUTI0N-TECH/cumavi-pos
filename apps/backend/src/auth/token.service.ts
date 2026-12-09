import { Injectable } from '@nestjs/common';
import { JwtService } from '@nestjs/jwt';
import { InjectRepository } from '@nestjs/typeorm';
import { createHash, randomBytes, randomUUID } from 'crypto';
import { IsNull, Not, Repository } from 'typeorm';
import { AuditService } from '../common/audit/audit.service';
import { unauthorized } from '../common/errors/app-error';
import { envs } from '../config/envs.config';
import { RefreshToken } from './entities/refresh-token.entity';

export interface AccessTokenPayload {
  /** userId */
  sub: string;
  /** familia de refresh tokens (sesión) */
  sid: string;
}

export interface IssuedTokens {
  accessToken: string;
  /** segundos */
  accessTokenExpiresIn: number;
  refreshToken: string;
  refreshTokenExpiresAt: string;
  sessionId: string;
}

export interface ClientMeta {
  ip?: string | null;
  userAgent?: string | null;
}

export interface RotatedSession extends IssuedTokens {
  userId: string;
}

export const hashToken = (token: string) =>
  createHash('sha256').update(token).digest('hex');

/**
 * Access token JWT corto + refresh token opaco rotativo (patrón de los códigos
 * SSO de LaCase: solo se guarda el hash y el consumo es un UPDATE atómico).
 */
@Injectable()
export class TokenService {
  constructor(
    private readonly jwt: JwtService,
    @InjectRepository(RefreshToken)
    private readonly tokens: Repository<RefreshToken>,
    private readonly audit: AuditService,
  ) {}

  async issue(
    userId: string,
    options: ClientMeta & {
      familyId?: string;
      parentId?: string | null;
      deviceId?: string | null;
    } = {},
  ): Promise<IssuedTokens> {
    const familyId = options.familyId ?? randomUUID();
    const refreshToken = randomBytes(32).toString('base64url');
    const expiresAt = new Date(
      Date.now() + envs.JWT_REFRESH_TTL_DAYS * 24 * 60 * 60 * 1000,
    );

    await this.tokens.insert({
      user_id: userId,
      family_id: familyId,
      token_hash: hashToken(refreshToken),
      parent_id: options.parentId ?? null,
      device_id: options.deviceId ?? null,
      expires_at: expiresAt,
      ip: options.ip?.slice(0, 64) ?? null,
      user_agent: options.userAgent?.slice(0, 255) ?? null,
    });

    const payload: AccessTokenPayload = { sub: userId, sid: familyId };
    const accessToken = await this.jwt.signAsync(payload, {
      expiresIn: envs.JWT_ACCESS_TTL,
    });

    return {
      accessToken,
      accessTokenExpiresIn: envs.JWT_ACCESS_TTL,
      refreshToken,
      refreshTokenExpiresAt: expiresAt.toISOString(),
      sessionId: familyId,
    };
  }

  /**
   * Consume un refresh token y emite uno nuevo de la misma familia.
   * Sin transacción a propósito: si el token ya estaba usado, la revocación
   * de la familia debe quedar guardada aunque la petición falle.
   */
  async rotate(
    refreshToken: string,
    meta: ClientMeta,
  ): Promise<RotatedSession> {
    const hash = hashToken(refreshToken);

    const consumed = await this.tokens
      .createQueryBuilder()
      .update(RefreshToken)
      .set({ used_at: () => 'now()' })
      .where('token_hash = :hash', { hash })
      .andWhere('used_at IS NULL')
      .andWhere('revoked_at IS NULL')
      .andWhere('expires_at > now()')
      .returning(['id', 'user_id', 'family_id', 'device_id'])
      .execute();

    const row = (
      consumed.raw as Array<{
        id: string;
        user_id: string;
        family_id: string;
        device_id: string | null;
      }>
    )[0];

    if (!row) {
      const existing = await this.tokens.findOne({
        where: { token_hash: hash },
        select: { id: true, user_id: true, family_id: true, used_at: true },
      });
      if (existing?.used_at) {
        // Un token ya usado volvió: posible robo. Se corta toda la sesión.
        await this.revokeFamily(existing.family_id, 'reuse');
        await this.audit.log({
          userId: existing.user_id,
          action: 'auth.refresh_reused',
          entity: 'session',
          entityId: existing.family_id,
          ip: meta.ip ?? null,
        });
        throw unauthorized(
          'refreshTokenReused',
          'Refresh token already used; session revoked',
        );
      }
      throw unauthorized(
        'refreshTokenInvalid',
        'Invalid or expired refresh token',
      );
    }

    const issued = await this.issue(row.user_id, {
      ...meta,
      familyId: row.family_id,
      parentId: row.id,
      deviceId: row.device_id,
    });
    return { ...issued, userId: row.user_id };
  }

  async revokeFamily(familyId: string, reason: string): Promise<void> {
    await this.tokens.update(
      { family_id: familyId, revoked_at: IsNull() },
      { revoked_at: new Date(), revoked_reason: reason },
    );
  }

  /**
   * Cierra todas las sesiones del usuario (cambio o reset de contraseña),
   * salvo `exceptFamilyId` (la sesión desde la que cambió su contraseña).
   */
  async revokeAllForUser(
    userId: string,
    reason: string,
    exceptFamilyId?: string,
  ): Promise<void> {
    await this.tokens.update(
      {
        user_id: userId,
        revoked_at: IsNull(),
        ...(exceptFamilyId ? { family_id: Not(exceptFamilyId) } : {}),
      },
      { revoked_at: new Date(), revoked_reason: reason },
    );
  }

  /** Dispositivo de la sesión (para desactivarlo al cerrar sesión). */
  async deviceOfFamily(familyId: string): Promise<string | null> {
    const token = await this.tokens.findOne({
      where: { family_id: familyId },
      select: { id: true, device_id: true },
      order: { created_at: 'DESC' },
    });
    return token?.device_id ?? null;
  }
}
