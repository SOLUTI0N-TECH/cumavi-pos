import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { normalizeName } from '../common/text/text';
import { Membership } from './entities/membership.entity';
import { RolePermission } from './entities/role-permission.entity';
import { Role } from './entities/role.entity';
import { ROLE_TEMPLATES, RoleTemplate } from './permission-catalog';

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

  async list(businessId: string): Promise<RoleDto[]> {
    const roles = await this.roles.find({
      where: { business_id: businessId },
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
}
