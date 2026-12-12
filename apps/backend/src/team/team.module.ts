import { Logger, Module, OnApplicationBootstrap } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { Branch } from '../business/entities/branch.entity';
import { Business } from '../business/entities/business.entity';
import { MembershipBranch } from './entities/membership-branch.entity';
import { Membership } from './entities/membership.entity';
import { Permission } from './entities/permission.entity';
import { RolePermission } from './entities/role-permission.entity';
import { Role } from './entities/role.entity';
import { BranchGuard } from './guards/branch.guard';
import { PermissionGuard } from './guards/permission.guard';
import { TenantGuard } from './guards/tenant.guard';
import { MembershipsService } from './memberships.service';
import { syncPermissionCatalog } from './permission-catalog.sync';
import { RolesService } from './roles.service';
import { TeamController } from './team.controller';
import { TenantContextService } from './tenant-context.service';

/** Membresías, roles, permisos y los guards de tenancy. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Membership,
      MembershipBranch,
      Role,
      RolePermission,
      Permission,
      Business,
      Branch,
    ]),
  ],
  controllers: [TeamController],
  providers: [
    TenantContextService,
    MembershipsService,
    RolesService,
    TenantGuard,
    BranchGuard,
    PermissionGuard,
  ],
  exports: [
    TenantContextService,
    MembershipsService,
    RolesService,
    TenantGuard,
    BranchGuard,
    PermissionGuard,
  ],
})
export class TeamModule implements OnApplicationBootstrap {
  private readonly logger = new Logger(TeamModule.name);

  constructor(private readonly dataSource: DataSource) {}

  /** El catálogo de permisos del código siempre está en la base. */
  async onApplicationBootstrap() {
    const { orphaned } = await syncPermissionCatalog(this.dataSource.manager);
    if (orphaned.length) {
      this.logger.warn(
        `Permissions in DB but not in the catalog: ${orphaned.join(', ')}`,
      );
    }
  }
}
