import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { AuthService, SessionDto } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';
import type { ClientMeta } from '../auth/token.service';
import { TokenService } from '../auth/token.service';
import { AuditService } from '../common/audit/audit.service';
import { locked, notFound, unprocessable } from '../common/errors/app-error';
import type { AuthUser, TenantContext } from '../common/tenancy/tenant-context';
import { Membership } from '../team/entities/membership.entity';
import { DevicesService } from '../users/devices.service';
import { UsersService } from '../users/users.service';
import { PinSwitchDto, SetPinDto } from './dtos/pin.dtos';
import {
  isAcceptablePin,
  MAX_FAILED_PINS,
  PIN_LOCK_MINUTES,
} from './pin-rules';

/** Quien puede tomar el celular con su PIN (sin correo ni permisos). */
export interface PinUserDto {
  membershipId: string;
  userId: string;
  name: string;
  roleName: string;
  isCurrent: boolean;
}

/**
 * PIN de cambio rápido de usuario (docs/modulos/usuarios.md USR-R6): solo
 * sirve en un dispositivo que ya tiene sesión de un miembro activo del mismo
 * negocio (la ruta es `@BusinessScoped()`); 5 fallos lo bloquean 15 minutos.
 */
@Injectable()
export class PinService {
  constructor(
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly tokens: TokenService,
    private readonly devices: DevicesService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
  ) {}

  /** Define o cambia mi PIN en una de mis membresías (pide la contraseña). */
  async setPin(
    user: AuthUser,
    membershipId: string,
    dto: SetPinDto,
  ): Promise<void> {
    const membership = await this.memberships.findOne({
      where: { id: membershipId, user_id: user.id, status: 'active' },
    });
    if (!membership) throw notFound('memberNotFound', 'Membership not found');
    const current = await this.users.findPasswordHash(user.id);
    if (!(await this.passwords.verify(dto.currentPassword, current))) {
      throw unprocessable(
        'currentPasswordInvalid',
        'Current password is not correct',
      );
    }
    if (!isAcceptablePin(dto.pin)) {
      throw unprocessable('weakPin', 'Use 4 to 6 digits, not a simple pattern');
    }
    await this.memberships.update(membershipId, {
      pin_hash: await this.passwords.hash(dto.pin),
      pin_failed_attempts: 0,
      pin_locked_until: null,
      pin_updated_at: new Date(),
    });
    await this.audit.log({
      businessId: membership.business_id,
      userId: user.id,
      action: 'auth.pin_set',
      entity: 'membership',
      entityId: membershipId,
    });
  }

  /** Un encargado borra el PIN olvidado de un empleado (no lo ve ni lo elige). */
  async clearPin(ctx: TenantContext, memberId: string): Promise<void> {
    const membership = await this.memberships.findOne({
      where: { id: memberId, business_id: ctx.businessId },
    });
    if (!membership || membership.status === 'removed') {
      throw notFound('memberNotFound', 'Member not found');
    }
    await this.memberships.update(memberId, {
      pin_hash: null,
      pin_failed_attempts: 0,
      pin_locked_until: null,
      pin_updated_at: new Date(),
    });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'auth.pin_cleared',
      entity: 'membership',
      entityId: memberId,
    });
  }

  /**
   * Miembros activos con PIN que pueden entrar a [branchId] (o a cualquier
   * sucursal si no llega), por nombre.
   */
  async candidates(
    ctx: TenantContext,
    branchId: string | undefined,
  ): Promise<PinUserDto[]> {
    const qb = this.memberships
      .createQueryBuilder('m')
      .innerJoinAndSelect('m.user', 'u')
      .innerJoinAndSelect('m.role', 'r')
      .where('m.business_id = :businessId', { businessId: ctx.businessId })
      .andWhere(`m.status = 'active'`)
      .andWhere('m.pin_hash IS NOT NULL')
      .andWhere('u.is_active');
    if (branchId) {
      qb.andWhere(
        `(m.is_owner OR m.all_branches OR EXISTS (
           SELECT 1 FROM membership_branches mb
           WHERE mb.membership_id = m.id AND mb.branch_id = :branchId))`,
        { branchId },
      );
    }
    const rows = await qb.orderBy('u.display_name', 'ASC').getMany();
    return rows.map((m) => ({
      membershipId: m.id,
      userId: m.user_id,
      name: m.user.display_name,
      roleName: m.role.name,
      isCurrent: m.user_id === ctx.userId,
    }));
  }

  /**
   * Cambia de usuario en este dispositivo: cierra la sesión de quien llama
   * (y deja de mandarle push aquí) y abre la del dueño del PIN. Sin
   * transacción: un fallo tiene que quedar contado.
   */
  async switch(
    ctx: TenantContext,
    caller: AuthUser,
    dto: PinSwitchDto,
    meta: ClientMeta,
  ): Promise<SessionDto> {
    const target = await this.memberships.findOne({
      where: {
        id: dto.membershipId,
        business_id: ctx.businessId,
        status: 'active',
      },
    });
    if (!target?.pin_hash || !(await this.users.isActive(target.user_id))) {
      await this.passwords.verifyDummy(dto.pin);
      throw notFound('pinUserNotFound', 'No one with a PIN here');
    }
    if (target.pin_locked_until && target.pin_locked_until > new Date()) {
      throw this.pinLocked(target.pin_locked_until);
    }
    if (!(await this.passwords.verify(dto.pin, target.pin_hash))) {
      await this.failed(ctx, target, meta);
    }

    await this.memberships.update(target.id, {
      pin_failed_attempts: 0,
      pin_locked_until: null,
    });
    const deviceId = await this.tokens.deviceOfFamily(caller.sessionId);
    await this.tokens.revokeFamily(caller.sessionId, 'pin_switch');
    if (deviceId) await this.devices.deactivate(deviceId);
    const session = await this.auth.startSession(
      await this.users.findById(target.user_id),
      dto.device,
      meta,
    );
    await this.audit.log({
      businessId: ctx.businessId,
      userId: target.user_id,
      action: 'auth.pin_switch',
      entity: 'membership',
      entityId: target.id,
      data: { fromUserId: caller.id },
      ip: meta.ip ?? null,
    });
    return session;
  }

  /** Cuenta el fallo (atómico) y responde `invalidPin` o `pinLocked`. */
  private async failed(
    ctx: TenantContext,
    target: Membership,
    meta: ClientMeta,
  ): Promise<never> {
    const rows: [
      Array<{ pin_failed_attempts: number; pin_locked_until: Date | null }>,
      number,
    ] = await this.memberships.query(
      `UPDATE memberships
       SET pin_failed_attempts = CASE
             WHEN pin_failed_attempts + 1 >= $2 THEN 0
             ELSE pin_failed_attempts + 1 END,
           pin_locked_until = CASE
             WHEN pin_failed_attempts + 1 >= $2
             THEN now() + make_interval(mins => $3)
             ELSE pin_locked_until END
       WHERE id = $1
       RETURNING pin_failed_attempts, pin_locked_until`,
      [target.id, MAX_FAILED_PINS, PIN_LOCK_MINUTES],
    );
    const row = rows[0]?.[0];
    const lockedUntil =
      row?.pin_locked_until && row.pin_locked_until > new Date()
        ? row.pin_locked_until
        : null;
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: lockedUntil ? 'auth.pin_locked' : 'auth.pin_failed',
      entity: 'membership',
      entityId: target.id,
      ip: meta.ip ?? null,
    });
    if (lockedUntil) throw this.pinLocked(lockedUntil);
    // 422 y no 401: la app refresca la sesión ante un 401 y reintentaría.
    throw unprocessable('invalidPin', 'Wrong PIN', {
      attemptsLeft: MAX_FAILED_PINS - (row?.pin_failed_attempts ?? 0),
    });
  }

  private pinLocked(until: Date) {
    return locked('pinLocked', 'Too many wrong PINs', {
      retryAfterSeconds: Math.max(
        1,
        Math.ceil((until.getTime() - Date.now()) / 1000),
      ),
    });
  }
}
