import {
  applyDecorators,
  CanActivate,
  ExecutionContext,
  Injectable,
  SetMetadata,
  UseGuards,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { ApiBearerAuth } from '@nestjs/swagger';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { forbidden, unauthorized } from '../common/errors/app-error';
import type { AppRequest } from '../common/tenancy/app-request';
import { SuperAdmin } from './entities/super-admin.entity';
import type { PlatformPermission } from './platform.constants';

export const PLATFORM_PERMISSION_KEY = 'platform:permission';

/**
 * Rutas `/v1/admin/*` (equipo de Cumavi). Corre después del guard global de
 * JWT; un superadmin no tiene acceso a los datos de los negocios por serlo
 * (PLA-R1). Basado en `SuperAdminGuard` de LaCase, pero lee la metadata del
 * método y de la clase.
 */
@Injectable()
export class SuperAdminGuard implements CanActivate {
  constructor(
    private readonly reflector: Reflector,
    @InjectRepository(SuperAdmin)
    private readonly superAdmins: Repository<SuperAdmin>,
  ) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    const request = context.switchToHttp().getRequest<AppRequest>();
    if (!request.user) throw unauthorized('unauthenticated');

    const superAdmin = await this.superAdmins.findOne({
      where: { user_id: request.user.id, is_active: true },
      relations: { role: { role_permissions: true } },
    });
    if (!superAdmin) {
      throw forbidden('permissionDenied', 'Platform access only');
    }

    const required = this.reflector.getAllAndOverride<
      PlatformPermission | undefined
    >(PLATFORM_PERMISSION_KEY, [context.getHandler(), context.getClass()]);
    const granted = new Set(
      superAdmin.role.role_permissions.map((rp) => rp.permission_key),
    );
    if (required && !granted.has(required)) {
      throw forbidden('permissionDenied', 'Missing platform permission', {
        permission: required,
      });
    }
    return true;
  }
}

/** Exige ser superadmin con ese permiso de plataforma. */
export const RequirePlatformPermission = (permission: PlatformPermission) =>
  applyDecorators(
    SetMetadata(PLATFORM_PERMISSION_KEY, permission),
    UseGuards(SuperAdminGuard),
    ApiBearerAuth(),
  );
