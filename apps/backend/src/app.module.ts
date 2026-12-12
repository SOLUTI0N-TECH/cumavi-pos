import { Module } from '@nestjs/common';
import { APP_FILTER, APP_GUARD, APP_INTERCEPTOR } from '@nestjs/core';
import { EventEmitterModule } from '@nestjs/event-emitter';
import { ThrottlerGuard, ThrottlerModule } from '@nestjs/throttler';
import { TypeOrmModule } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { addTransactionalDataSource } from 'typeorm-transactional';
import { AuditModule } from './audit/audit.module';
import { AuthModule } from './auth/auth.module';
import { JwtAuthGuard } from './auth/guards/jwt-auth.guard';
import { BusinessModule } from './business/business.module';
import { CatalogModule } from './catalog/catalog.module';
import { InventoryModule } from './inventory/inventory.module';
import { PaymentsModule } from './payments/payments.module';
import { CashModule } from './cash/cash.module';
import { SalesModule } from './sales/sales.module';
import { MembersModule } from './members/members.module';
import { CustomersModule } from './customers/customers.module';
import { PurchasesModule } from './purchases/purchases.module';
import { RealtimeModule } from './realtime/realtime.module';
import { NotificationsModule } from './notifications/notifications.module';
import { StoreModule } from './store/store.module';
import { OrdersModule } from './orders/orders.module';
import { CommonModule } from './common/common.module';
import { HttpExceptionFilter } from './common/http-exception/http-exception.filter';
import { ResponseInterceptor } from './common/response/response.interceptor';
import { envs } from './config/envs.config';
import { dataSourceOptions } from './database/datasource.config';
import { FilesModule } from './files/files.module';
import { FirebaseModule } from './firebase/firebase.module';
import { HealthController } from './health/health.controller';
import { LoggingModule } from './logging/logging.module';
import { PlatformModule } from './platform/platform.module';
import { RedisModule } from './redis/redis.module';
import { BranchGuard } from './team/guards/branch.guard';
import { PermissionGuard } from './team/guards/permission.guard';
import { TenantGuard } from './team/guards/tenant.guard';
import { TeamModule } from './team/team.module';
import { UsersModule } from './users/users.module';

@Module({
  imports: [
    LoggingModule,
    EventEmitterModule.forRoot(),
    // En tests todas las peticiones vienen de la misma IP: sin límite.
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60_000, limit: 300 }],
      skipIf: () => envs.isTest,
    }),
    TypeOrmModule.forRootAsync({
      useFactory: () => dataSourceOptions,
      dataSourceFactory: (options) =>
        Promise.resolve(addTransactionalDataSource(new DataSource(options!))),
    }),
    RedisModule,
    CommonModule,
    FilesModule,
    FirebaseModule,
    UsersModule,
    TeamModule,
    AuditModule,
    AuthModule,
    BusinessModule,
    CatalogModule,
    InventoryModule,
    PaymentsModule,
    CashModule,
    SalesModule,
    MembersModule,
    CustomersModule,
    PurchasesModule,
    RealtimeModule,
    NotificationsModule,
    StoreModule,
    OrdersModule,
    PlatformModule,
  ],
  controllers: [HealthController],
  providers: [
    { provide: APP_INTERCEPTOR, useClass: ResponseInterceptor },
    { provide: APP_FILTER, useClass: HttpExceptionFilter },
    // Guards globales: corren en este orden en todas las rutas.
    { provide: APP_GUARD, useClass: ThrottlerGuard },
    { provide: APP_GUARD, useExisting: JwtAuthGuard }, // identidad (salvo @Public)
    { provide: APP_GUARD, useExisting: TenantGuard }, // @BusinessScoped
    { provide: APP_GUARD, useExisting: BranchGuard }, // @BranchScoped
    { provide: APP_GUARD, useExisting: PermissionGuard }, // @RequirePermission
  ],
})
export class AppModule {}
