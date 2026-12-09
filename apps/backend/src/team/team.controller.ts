import {
  Body,
  Controller,
  Delete,
  Get,
  HttpCode,
  Param,
  ParseUUIDPipe,
  Patch,
  Post,
} from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import {
  BusinessScoped,
  Ctx,
  CurrentUser,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { AuthUser, TenantContext } from '../common/tenancy/tenant-context';
import { CreateRoleDto, UpdateRoleDto } from './dtos/role.dtos';
import {
  MembershipsService,
  MembershipSummaryDto,
} from './memberships.service';
import { PERMISSION_CATALOG } from './permission-catalog';
import { RoleDto, RolesService } from './roles.service';

@ApiTags('team')
@ApiBearerAuth()
@Controller()
export class TeamController {
  constructor(
    private readonly memberships: MembershipsService,
    private readonly roles: RolesService,
  ) {}

  /** Negocios, rol, permisos y sucursales del usuario. */
  @Get('me/memberships')
  myMemberships(
    @CurrentUser() user: AuthUser,
  ): Promise<MembershipSummaryDto[]> {
    return this.memberships.listForUser(user.id);
  }

  /** Catálogo de permisos agrupado por módulo (para la pantalla de roles). */
  @Get('permissions')
  permissions() {
    const modules = new Map<string, typeof PERMISSION_CATALOG>();
    for (const perm of PERMISSION_CATALOG) {
      modules.set(perm.module, [...(modules.get(perm.module) ?? []), perm]);
    }
    return [...modules.entries()].map(([module, permissions]) => ({
      module,
      permissions: permissions.map((perm) => ({
        key: perm.key,
        scope: perm.scope,
        description: perm.description,
        sensitive: perm.sensitive ?? false,
      })),
    }));
  }

  @Get('roles')
  @BusinessScoped()
  @RequirePermission('member.view')
  listRoles(@Ctx() ctx: TenantContext): Promise<RoleDto[]> {
    return this.roles.list(ctx.businessId);
  }

  @Post('roles')
  @BusinessScoped()
  @RequirePermission('role.manage')
  createRole(
    @Ctx() ctx: TenantContext,
    @Body() dto: CreateRoleDto,
  ): Promise<RoleDto> {
    return this.roles.create(ctx, dto);
  }

  @Patch('roles/:id')
  @BusinessScoped()
  @RequirePermission('role.manage')
  updateRole(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
    @Body() dto: UpdateRoleDto,
  ): Promise<RoleDto> {
    return this.roles.update(ctx, id, dto);
  }

  @Delete('roles/:id')
  @HttpCode(204)
  @BusinessScoped()
  @RequirePermission('role.manage')
  removeRole(
    @Ctx() ctx: TenantContext,
    @Param('id', ParseUUIDPipe) id: string,
  ): Promise<void> {
    return this.roles.remove(ctx, id);
  }
}
