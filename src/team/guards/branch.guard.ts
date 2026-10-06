import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { InjectRepository } from '@nestjs/typeorm';
import { isUUID } from 'class-validator';
import { Repository } from 'typeorm';
import { Branch } from '../../business/entities/branch.entity';
import { forbidden, notFound } from '../../common/errors/app-error';
import type { AppRequest } from '../../common/tenancy/app-request';
import {
  BRANCH_HEADER,
  canAccessBranch,
} from '../../common/tenancy/tenant-context';
import { BRANCH_SCOPED_KEY } from '../../common/tenancy/tenancy.decorators';

/**
 * Rutas `@BranchScoped()`: `x-branch-id` debe ser una sucursal activa del
 * negocio y estar entre las permitidas al miembro. Corre después de
 * `TenantGuard`.
 */
@Injectable()
export class BranchGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(Branch) private readonly branches: Repository<Branch>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const scoped = this.reflector.getAllAndOverride<boolean>(
      BRANCH_SCOPED_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!scoped) return true;

    const request = context.switchToHttp().getRequest<AppRequest>();
    const tenant = request.tenant;
    if (!tenant) {
      throw new Error('BranchGuard needs TenantGuard to run first');
    }

    const branchId = request.headers[BRANCH_HEADER];
    if (typeof branchId !== 'string' || !branchId) {
      throw forbidden('branchRequired', `${BRANCH_HEADER} header is required`);
    }
    if (!isUUID(branchId)) {
      throw notFound('branchNotFound', 'Branch not found');
    }

    const branch = await this.branches.findOne({
      where: { id: branchId, business_id: tenant.businessId },
      select: { id: true, is_active: true },
    });
    if (!branch || !branch.is_active) {
      throw notFound('branchNotFound', 'Branch not found or inactive');
    }
    if (!canAccessBranch(tenant, branchId)) {
      throw forbidden('branchForbidden', 'Branch not allowed', { branchId });
    }

    tenant.branchId = branchId;
    return true;
  }
}
