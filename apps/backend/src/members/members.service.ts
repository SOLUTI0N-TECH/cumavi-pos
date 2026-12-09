import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { isEmail } from 'class-validator';
import { In, Not, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AuthService } from '../auth/auth.service';
import { PasswordService } from '../auth/password.service';
import { Branch } from '../business/entities/branch.entity';
import { AuditService } from '../common/audit/audit.service';
import { afterCommit } from '../common/events/after-commit';
import {
  conflict,
  forbidden,
  notFound,
  unprocessable,
} from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { normalizeEmail } from '../common/text/text';
import { MembershipBranch } from '../team/entities/membership-branch.entity';
import {
  Membership,
  type MembershipStatus,
} from '../team/entities/membership.entity';
import { Role } from '../team/entities/role.entity';
import { MembershipsService } from '../team/memberships.service';
import {
  TENANT_INVALIDATE_EVENT,
  TenantContextService,
  type TenantInvalidateEvent,
} from '../team/tenant-context.service';
import { RealtimeService } from '../realtime/realtime.service';
import { UsersService } from '../users/users.service';
import { CreateMemberDto, UpdateMemberDto } from './dtos/member.dtos';

export interface MemberDto {
  id: string;
  userId: string;
  displayName: string;
  email: string;
  phone: string | null;
  isOwner: boolean;
  status: MembershipStatus;
  role: { id: string; name: string; templateKey: string | null };
  allBranches: boolean;
  branches: Array<{ id: string; name: string; code: string }>;
  /** Definió su PIN de cambio rápido (el PIN nunca sale). */
  hasPin: boolean;
  joinedAt: string;
  lastLoginAt: string | null;
}

/**
 * Equipo del negocio (docs/modulos/usuarios.md, B8 mínimo): el dueño crea la
 * cuenta del empleado con una contraseña temporal; si el correo ya existe solo
 * se agrega la membresía (USR-R3).
 */
@Injectable()
export class MembersService {
  constructor(
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @InjectRepository(MembershipBranch)
    private readonly membershipBranches: Repository<MembershipBranch>,
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    private readonly memberService: MembershipsService,
    private readonly users: UsersService,
    private readonly passwords: PasswordService,
    private readonly auth: AuthService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
    private readonly tenants: TenantContextService,
    private readonly realtime: RealtimeService,
  ) {}

  /** Activos y suspendidos (los quitados no se listan). */
  async list(ctx: TenantContext): Promise<MemberDto[]> {
    const rows = await this.memberships.find({
      where: { business_id: ctx.businessId, status: Not('removed') },
      relations: { user: true, role: true, branches: { branch: true } },
      order: { is_owner: 'DESC', joined_at: 'ASC' },
    });
    return rows.map((row) => this.toDto(row));
  }

  async get(ctx: TenantContext, id: string): Promise<MemberDto> {
    return this.toDto(await this.findOwned(ctx, id));
  }

  @Transactional()
  async create(
    ctx: TenantContext,
    dto: CreateMemberDto,
  ): Promise<{ member: MemberDto; temporaryPassword: string | null }> {
    const email = normalizeEmail(dto.email);
    if (!isEmail(email)) {
      throw unprocessable('invalidEmail', 'Invalid email');
    }
    const role = await this.findRole(ctx, dto.roleId);
    const branchIds = await this.validBranches(
      ctx,
      dto.allBranches,
      dto.branchIds,
    );

    let user = await this.users.findByEmailWithPassword(email);
    let temporaryPassword: string | null = null;
    if (!user) {
      const password = dto.password ?? this.passwords.temporary();
      this.passwords.assertPolicy(password);
      user = await this.users.createWithPassword({
        displayName: dto.displayName,
        email,
        phone: dto.phone,
        passwordHash: await this.passwords.hash(password),
        mustChangePassword: true,
      });
      temporaryPassword = dto.password ? null : password;
    }

    const existing = await this.memberships.findOne({
      where: { business_id: ctx.businessId, user_id: user.id },
    });
    let membershipId: string;
    if (existing && existing.status !== 'removed') {
      throw conflict(
        'businessAlreadyRegistered',
        'This person is already in the team',
      );
    } else if (existing) {
      // Vuelve alguien que fue quitado: se reactiva con el nuevo rol.
      await this.memberships.update(existing.id, {
        status: 'active',
        role_id: role.id,
        all_branches: dto.allBranches,
        invited_by: ctx.userId,
      });
      await this.replaceBranches(existing.id, dto.allBranches ? [] : branchIds);
      membershipId = existing.id;
    } else {
      const created = await this.memberService.add({
        businessId: ctx.businessId,
        userId: user.id,
        roleId: role.id,
        allBranches: dto.allBranches,
        branchIds,
        invitedBy: ctx.userId,
      });
      membershipId = created.id;
    }

    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'member.created',
      entity: 'membership',
      entityId: membershipId,
      data: { email, roleId: role.id, newAccount: temporaryPassword !== null },
    });
    await this.invalidate(ctx.businessId, user.id);
    return { member: await this.get(ctx, membershipId), temporaryPassword };
  }

  /** Rol, sucursales y suspender o reactivar. El dueño no se toca (USR-R2). */
  @Transactional()
  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdateMemberDto,
  ): Promise<MemberDto> {
    const member = await this.findOwned(ctx, id);
    this.assertNotOwner(member);
    if (member.status === 'removed') {
      throw notFound('memberNotFound', 'Member not found');
    }
    const patch: Partial<Membership> = {};
    if (dto.roleId && dto.roleId !== member.role_id) {
      patch.role_id = (await this.findRole(ctx, dto.roleId)).id;
    }
    if (dto.allBranches !== undefined || dto.branchIds !== undefined) {
      const allBranches = dto.allBranches ?? member.all_branches;
      const branchIds = await this.validBranches(
        ctx,
        allBranches,
        dto.branchIds ?? member.branches.map((b) => b.branch_id),
      );
      patch.all_branches = allBranches;
      await this.replaceBranches(member.id, allBranches ? [] : branchIds);
    }
    if (dto.status && dto.status !== member.status) patch.status = dto.status;
    if (Object.keys(patch).length) await this.memberships.update(id, patch);

    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action:
        dto.status === 'suspended'
          ? 'member.suspended'
          : patch.role_id
            ? 'member.role_changed'
            : 'member.updated',
      entity: 'membership',
      entityId: id,
      data: { ...dto },
    });
    await this.invalidate(ctx.businessId, member.user_id);
    if (patch.status === 'suspended') this.disconnect(member.user_id);
    return this.get(ctx, id);
  }

  @Transactional()
  async remove(ctx: TenantContext, id: string): Promise<void> {
    const member = await this.findOwned(ctx, id);
    this.assertNotOwner(member);
    await this.memberships.update(id, { status: 'removed' });
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'member.removed',
      entity: 'membership',
      entityId: id,
    });
    await this.invalidate(ctx.businessId, member.user_id);
    this.disconnect(member.user_id);
  }

  /**
   * Contraseña temporal (USR-R8): solo si la persona no trabaja en otro
   * negocio; si no, la resetea el superadmin.
   */
  @Transactional()
  async resetPassword(
    ctx: TenantContext,
    id: string,
  ): Promise<{ temporaryPassword: string }> {
    const member = await this.findOwned(ctx, id);
    this.assertNotOwner(member);
    const elsewhere = await this.memberships.count({
      where: {
        user_id: member.user_id,
        business_id: Not(ctx.businessId),
        status: In(['active', 'suspended']),
      },
    });
    if (elsewhere > 0) {
      throw forbidden(
        'memberInOtherBusiness',
        'This person works in another business; ask Cumavi support',
      );
    }
    return this.auth.resetPassword(member.user_id, {
      userId: ctx.userId,
      businessId: ctx.businessId,
    });
  }

  private async findOwned(ctx: TenantContext, id: string) {
    const member = await this.memberships.findOne({
      where: { id, business_id: ctx.businessId },
      relations: { user: true, role: true, branches: { branch: true } },
    });
    if (!member || member.status === 'removed') {
      throw notFound('memberNotFound', 'Member not found', { memberId: id });
    }
    return member;
  }

  private assertNotOwner(member: Membership) {
    if (member.is_owner) {
      throw conflict(
        'lastOwnerCannotLeave',
        'The owner cannot be changed, suspended or removed',
      );
    }
  }

  private async findRole(ctx: TenantContext, id: string): Promise<Role> {
    const role = await this.roles.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!role) {
      throw notFound('roleNotFound', 'Role not found', { roleId: id });
    }
    return role;
  }

  /** USR-R4: sin `allBranches`, al menos una sucursal del negocio. */
  private async validBranches(
    ctx: TenantContext,
    allBranches: boolean,
    ids: string[] = [],
  ): Promise<string[]> {
    if (allBranches) return [];
    const unique = [...new Set(ids)];
    if (!unique.length) {
      throw unprocessable('validationFailed', 'Choose at least one branch', {
        fields: { branchIds: ['at least one branch'] },
      });
    }
    const found = await this.branches.count({
      where: { id: In(unique), business_id: ctx.businessId },
    });
    if (found !== unique.length) {
      throw notFound('branchNotFound', 'Branch not found');
    }
    return unique;
  }

  private async replaceBranches(membershipId: string, branchIds: string[]) {
    await this.membershipBranches.delete({ membership_id: membershipId });
    if (branchIds.length) {
      await this.membershipBranches.insert(
        branchIds.map((branchId) => ({
          membership_id: membershipId,
          branch_id: branchId,
        })),
      );
    }
  }

  /**
   * Borra el cache de contexto (60 s) ya y otra vez al confirmar, para que
   * una petición concurrente no vuelva a cachear el estado anterior.
   */
  private async invalidate(businessId: string, userId: string) {
    const event: TenantInvalidateEvent = { businessId, userId };
    await this.tenants.invalidate(event);
    runOnTransactionCommit(() => {
      void this.events.emitAsync(TENANT_INVALIDATE_EVENT, event);
    });
  }

  /** Cierra sus sockets al confirmar (USR-R5). */
  private disconnect(userId: string) {
    afterCommit(() => this.realtime.disconnectUser(userId));
  }

  private toDto(member: Membership): MemberDto {
    return {
      id: member.id,
      userId: member.user_id,
      displayName: member.user.display_name,
      email: member.user.email,
      phone: member.user.phone_e164,
      isOwner: member.is_owner,
      status: member.status,
      role: {
        id: member.role.id,
        name: member.role.name,
        templateKey: member.role.template_key,
      },
      allBranches: member.is_owner || member.all_branches,
      hasPin: member.pin_hash !== null,
      branches: member.branches
        .filter((mb) => mb.branch)
        .map((mb) => ({
          id: mb.branch.id,
          name: mb.branch.name,
          code: mb.branch.code,
        }))
        .sort((a, b) => a.code.localeCompare(b.code)),
      joinedAt: member.joined_at.toISOString(),
      lastLoginAt: member.user.last_login_at?.toISOString() ?? null,
    };
  }
}
