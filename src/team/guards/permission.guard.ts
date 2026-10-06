import { CanActivate, ExecutionContext, Injectable } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { forbidden } from '../../common/errors/app-error';
import type { AppRequest } from '../../common/tenancy/app-request';
import { can } from '../../common/tenancy/tenant-context';
import {
  REQUIRED_PERMISSIONS_KEY,
  RequiredPermissions,
} from '../../common/tenancy/tenancy.decorators';

/** `@RequirePermission` / `@RequireAnyPermission`: el dueño siempre pasa. */
@Injectable()
export class PermissionGuard implements CanActivate {
  constructor(private readonly reflector: Reflector) {}

  canActivate(context: ExecutionContext): boolean {
    const required = this.reflector.getAllAndOverride<
      RequiredPermissions | undefined
    >(REQUIRED_PERMISSIONS_KEY, [context.getHandler(), context.getClass()]);
    if (!required?.permissions.length) return true;

    const tenant = context.switchToHttp().getRequest<AppRequest>().tenant;
    if (!tenant) {
      throw new Error(
        '@RequirePermission needs @BusinessScoped() or @BranchScoped()',
      );
    }

    const granted =
      required.mode === 'all'
        ? required.permissions.every((perm) => can(tenant, perm))
        : required.permissions.some((perm) => can(tenant, perm));

    if (!granted) {
      const missing = required.permissions.filter((perm) => !can(tenant, perm));
      throw forbidden('permissionDenied', 'Permission denied', {
        permission: required.mode === 'all' ? missing[0] : required.permissions,
      });
    }
    return true;
  }
}
