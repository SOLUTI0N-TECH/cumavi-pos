import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessModule } from '../business/business.module';
import { Business } from '../business/entities/business.entity';
import { AdminBusinessesController } from './admin-businesses.controller';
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
  ],
  controllers: [AdminBusinessesController],
  providers: [SuperAdminGuard],
})
export class PlatformModule {}
