import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { In, Repository } from 'typeorm';
import { Branch } from '../business/entities/branch.entity';
import { Business } from '../business/entities/business.entity';
import { FilesService } from '../files/files.service';
import { MembershipBranch } from './entities/membership-branch.entity';
import { Membership } from './entities/membership.entity';
import { ALL_PERMISSION_KEYS } from './permission-catalog';

export interface MembershipSummaryDto {
  id: string;
  isOwner: boolean;
  allBranches: boolean;
  business: {
    id: string;
    name: string;
    slug: string;
    logoUrl: string | null;
    status: Business['status'];
  };
  role: { id: string; name: string; templateKey: string | null };
  /** Definió su PIN de cambio rápido en este negocio. */
  hasPin: boolean;
  /** Permisos efectivos (el dueño tiene todos). */
  permissions: string[];
  /** Sucursales activas a las que puede entrar. */
  branches: Array<{
    id: string;
    name: string;
    code: string;
    isDefault: boolean;
  }>;
}

export interface AddMemberInput {
  businessId: string;
  userId: string;
  roleId: string;
  isOwner?: boolean;
  allBranches: boolean;
  branchIds?: string[];
  invitedBy?: string | null;
}

@Injectable()
export class MembershipsService {
  constructor(
    @InjectRepository(Membership)
    private readonly memberships: Repository<Membership>,
    @InjectRepository(MembershipBranch)
    private readonly membershipBranches: Repository<MembershipBranch>,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
    private readonly files: FilesService,
  ) {}

  async add(input: AddMemberInput): Promise<Membership> {
    const membership = await this.memberships.save(
      this.memberships.create({
        business_id: input.businessId,
        user_id: input.userId,
        role_id: input.roleId,
        is_owner: input.isOwner ?? false,
        all_branches: input.isOwner ? true : input.allBranches,
        invited_by: input.invitedBy ?? null,
      }),
    );
    if (!membership.all_branches && input.branchIds?.length) {
      await this.membershipBranches.insert(
        input.branchIds.map((branchId) => ({
          membership_id: membership.id,
          branch_id: branchId,
        })),
      );
    }
    return membership;
  }

  /** Negocios donde el usuario trabaja, para `/me/memberships` y el login. */
  async listForUser(userId: string): Promise<MembershipSummaryDto[]> {
    const memberships = await this.memberships.find({
      where: { user_id: userId, status: 'active' },
      relations: {
        business: true,
        role: { role_permissions: true },
        branches: true,
      },
      order: { joined_at: 'ASC' },
    });
    if (!memberships.length) return [];

    const businessIds = memberships.map((m) => m.business_id);
    const branches = await this.branches.find({
      where: { business_id: In(businessIds), is_active: true },
      order: { is_default: 'DESC', name: 'ASC' },
    });
    const logos = await this.files.urlsByIds(
      memberships.map((m) => m.business.logo_file_id),
    );

    return memberships.map((m) => {
      const allowed = new Set(m.branches.map((mb) => mb.branch_id));
      const visible = branches.filter(
        (b) =>
          b.business_id === m.business_id &&
          (m.is_owner || m.all_branches || allowed.has(b.id)),
      );
      return {
        id: m.id,
        isOwner: m.is_owner,
        allBranches: m.is_owner || m.all_branches,
        business: {
          id: m.business.id,
          name: m.business.name,
          slug: m.business.slug,
          logoUrl: m.business.logo_file_id
            ? (logos.get(m.business.logo_file_id) ?? null)
            : null,
          status: m.business.status,
        },
        role: {
          id: m.role.id,
          name: m.role.name,
          templateKey: m.role.template_key,
        },
        hasPin: m.pin_hash !== null,
        permissions: m.is_owner
          ? [...ALL_PERMISSION_KEYS]
          : m.role.role_permissions.map((rp) => rp.permission_key).sort(),
        branches: visible.map((b) => ({
          id: b.id,
          name: b.name,
          code: b.code,
          isDefault: b.is_default,
        })),
      };
    });
  }
}
