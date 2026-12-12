import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuthModule } from '../auth/auth.module';
import { BusinessModule } from '../business/business.module';
import { Business } from '../business/entities/business.entity';
import { AdminBusinessesController } from './admin-businesses.controller';
import { AdminUsersController } from './admin-users.controller';
import {
  SuperAdmin,
  SuperAdminPermission,
  SuperAdminRole,
  SuperAdminRolePermission,
} from './entities/super-admin.entity';
import { SuperAdminGuard } from './super-admin.guard';

/** Administración de la plataforma (superadmin de LaCase adaptado). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      SuperAdmin,
      SuperAdminRole,
      SuperAdminPermission,
      SuperAdminRolePermission,
      Business,
    ]),
    BusinessModule,
    AuthModule,
  ],
  controllers: [AdminBusinessesController, AdminUsersController],
  providers: [SuperAdminGuard],
})
export class PlatformModule {}
