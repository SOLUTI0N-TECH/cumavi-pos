import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { isUUID } from 'class-validator';
import { notFound, unauthorized } from '../../common/errors/app-error';
import type { AppRequest } from '../../common/tenancy/app-request';
import { BUSINESS_HEADER } from '../../common/tenancy/tenant-context';
import { BUSINESS_SCOPED_KEY } from '../../common/tenancy/tenancy.decorators';
import { TenantContextService } from '../tenant-context.service';

/** Rutas `@BusinessScoped()`: valida `x-business-id` y arma `req.tenant`. */
@Injectable()
export class TenantGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    private readonly tenants: TenantContextService,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const scoped = this.reflector.getAllAndOverride<boolean>(
      BUSINESS_SCOPED_KEY,
      [context.getHandler(), context.getClass()],
    );
    if (!scoped) return true;

    const request = context.switchToHttp().getRequest<AppRequest>();
    if (!request.user) {
      throw unauthorized('unauthenticated');
    }

    const businessId = request.headers[BUSINESS_HEADER];
    if (typeof businessId !== 'string' || !isUUID(businessId)) {
      throw notFound(
        'businessNotFound',
        `${BUSINESS_HEADER} header is missing or invalid`,
      );
    }

    request.tenant = await this.tenants.resolve(request.user.id, businessId);
    return true;
  }
}
