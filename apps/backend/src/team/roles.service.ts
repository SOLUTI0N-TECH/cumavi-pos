import { randomUUID } from 'node:crypto';
import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Not, Repository } from 'typeorm';
import { runOnTransactionCommit, Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import { conflict, notFound, unprocessable } from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { normalizeName } from '../common/text/text';
import { CreateRoleDto, UpdateRoleDto } from './dtos/role.dtos';
import { Membership } from './entities/membership.entity';
import { RolePermission } from './entities/role-permission.entity';
import { Role } from './entities/role.entity';
import {
  ALL_PERMISSION_KEYS,
  ROLE_TEMPLATES,
  RoleTemplate,
} from './permission-catalog';
import {
  TENANT_INVALIDATE_EVENT,
  TenantContextService,
  type TenantInvalidateEvent,
} from './tenant-context.service';

export interface RoleDto {
  id: string;
  name: string;
  description: string | null;
  templateKey: string | null;
  isSystem: boolean;
  permissions: string[];
  memberCount: number;
}

@Injectable()
export class RolesService {
  constructor(
    @InjectRepository(Role) private readonly roles: Repository<Role>,
    @InjectRepository(RolePermission)
    private readonly rolePermissions: Repository<RolePermission>,
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
    private readonly tenants: TenantContextService,
  ) {}

  /** Copia las 4 plantillas al negocio (en la transacción del registro). */
  async createFromTemplates(
    businessId: string,
  ): Promise<Map<RoleTemplate['key'], Role>> {
    const created = new Map<RoleTemplate['key'], Role>();
    for (const template of ROLE_TEMPLATES) {
      const role = await this.roles.save(
        this.roles.create({
          business_id: businessId,
          template_key: template.key,
          name: template.name,
          name_normalized: normalizeName(template.name),
          description: template.description,
          is_system: true,
        }),
      );
      await this.rolePermissions.insert(
        template.permissions.map((key) => ({
          role_id: role.id,
          permission_key: key,
        })),
      );
      created.set(template.key, role);
    }
    return created;
  }

  async findByTemplate(
    businessId: string,
    templateKey: RoleTemplate['key'],
  ): Promise<Role | null> {
    return this.roles.findOne({
      where: { business_id: businessId, template_key: templateKey },
    });
  }

  async list(businessId: string, ids?: string[]): Promise<RoleDto[]> {
    const roles = await this.roles.find({
      where: { business_id: businessId, ...(ids && { id: In(ids) }) },
      relations: { role_permissions: true },
      order: { is_system: 'DESC', name: 'ASC' },
    });
    const counts: Array<{ role_id: string; count: string }> =
      await this.memberships
        .createQueryBuilder('m')
        .select('m.role_id', 'role_id')
        .addSelect('COUNT(*)', 'count')
        .where('m.business_id = :businessId', { businessId })
        .andWhere(`m.status <> 'removed'`)
        .groupBy('m.role_id')
        .getRawMany();
    const countByRole = new Map(
      counts.map((c) => [c.role_id, Number(c.count)]),
    );

    return roles.map((role) => ({
      id: role.id,
      name: role.name,
      description: role.description,
      templateKey: role.template_key,
      isSystem: role.is_system,
      permissions: role.role_permissions.map((rp) => rp.permission_key).sort(),
      memberCount: countByRole.get(role.id) ?? 0,
    }));
  }

  async get(ctx: TenantContext, id: string): Promise<RoleDto> {
    const [role] = await this.list(ctx.businessId, [id]);
    if (!role) throw notFound('roleNotFound', 'Role not found');
    return role;
  }

  /** Rol propio del negocio (ROL-R1). Reintentar con el mismo `id` no duplica. */
  @Transactional()
  async create(ctx: TenantContext, dto: CreateRoleDto): Promise<RoleDto> {
    if (dto.id) {
      const existing = await this.roles.findOne({
        where: { id: dto.id, business_id: ctx.businessId },
      });
      if (existing) return this.get(ctx, existing.id);
    }
    const keys = this.validKeys(dto.permissionKeys);
    const id = dto.id ?? randomUUID();
    await this.roles.insert({
      id,
      business_id: ctx.businessId,
      template_key: null,
      name: dto.name,
      name_normalized: normalizeName(dto.name),
      description: dto.description || null,
      is_system: false,
    });
    await this.rolePermissions.insert(
      keys.map((key) => ({ role_id: id, permission_key: key })),
    );
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'role.created',
      entity: 'role',
      entityId: id,
      data: { name: dto.name, permissions: keys },
    });
    return this.get(ctx, id);
  }

  /** Nombre, descripción y permisos; las plantillas también se editan (ROL-R5). */
  @Transactional()
  async update(
    ctx: TenantContext,
    id: string,
    dto: UpdateRoleDto,
  ): Promise<RoleDto> {
    const role = await this.findOwned(ctx, id);
    const patch: Partial<Role> = {};
    if (dto.name !== undefined && dto.name !== role.name) {
      patch.name = dto.name;
      patch.name_normalized = normalizeName(dto.name);
    }
    if (dto.description !== undefined) {
      patch.description = dto.description || null;
    }
    if (Object.keys(patch).length) await this.roles.update(id, patch);

    const before = role.role_permissions.map((rp) => rp.permission_key);
    let added: string[] = [];
    let removed: string[] = [];
    if (dto.permissionKeys) {
      const keys = this.validKeys(dto.permissionKeys);
      added = keys.filter((key) => !before.includes(key));
      removed = before.filter((key) => !keys.includes(key));
      if (removed.length) {
        await this.rolePermissions.delete({
          role_id: id,
          permission_key: In(removed),
        });
      }
      if (added.length) {
        await this.rolePermissions.insert(
          added.map((key) => ({ role_id: id, permission_key: key })),
        );
      }
    }
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'role.updated',
      entity: 'role',
      entityId: id,
      data: {
        name: dto.name ?? role.name,
        ...(patch.name && { previousName: role.name }),
        added,
        removed,
      },
    });
    // Los permisos cambian para todos los miembros con este rol (ROL-R6).
    if (added.length || removed.length) await this.invalidate(ctx.businessId);
    return this.get(ctx, id);
  }

  /**
   * Solo roles propios y sin miembros activos ni suspendidos (ROL-R4, ROL-R5).
   * Las membresías quitadas pasan al rol de plantilla Cajero (la FK es
   * RESTRICT y ya no dan acceso).
   */
  @Transactional()
  async remove(ctx: TenantContext, id: string): Promise<void> {
    const role = await this.findOwned(ctx, id);
    if (role.is_system) {
      throw conflict(
        'systemRoleCannotBeDeleted',
        'Template roles can be edited but not deleted',
      );
    }
    const memberCount = await this.memberships.count({
      where: { role_id: id, status: Not('removed') },
    });
    if (memberCount > 0) {
      throw conflict('roleInUse', 'Reassign its members first', {
        memberCount,
      });
    }
    const fallback = await this.findByTemplate(ctx.businessId, 'cashier');
    if (fallback) {
      await this.memberships.update(
        { role_id: id, status: 'removed' },
        { role_id: fallback.id },
      );
    }
    await this.roles.delete(id);
    await this.audit.log({
      businessId: ctx.businessId,
      userId: ctx.userId,
      action: 'role.deleted',
      entity: 'role',
      entityId: id,
      data: { name: role.name },
    });
  }

  private async findOwned(ctx: TenantContext, id: string): Promise<Role> {
    const role = await this.roles.findOne({
      where: { id, business_id: ctx.businessId },
      relations: { role_permissions: true },
    });
    if (!role) throw notFound('roleNotFound', 'Role not found');
    return role;
  }

  /** Claves del catálogo, sin repetir y ordenadas. */
  private validKeys(keys: string[]): string[] {
    const unique = [...new Set(keys)].sort();
    const unknown = unique.filter((key) => !ALL_PERMISSION_KEYS.includes(key));
    if (unknown.length) {
      throw unprocessable('unknownPermission', 'Unknown permission', {
        keys: unknown,
      });
    }
    return unique;
  }

  /** Cache de contexto de todo el negocio, ya y otra vez al confirmar. */
  private async invalidate(businessId: string) {
    const event: TenantInvalidateEvent = { businessId };
    await this.tenants.invalidate(event);
    runOnTransactionCommit(() => {
      void this.events.emitAsync(TENANT_INVALIDATE_EVENT, event);
    });
  }
}
