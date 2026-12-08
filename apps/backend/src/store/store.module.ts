import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Branch } from '../business/entities/branch.entity';
import { Business } from '../business/entities/business.entity';
import { CatalogModule } from '../catalog/catalog.module';
import { Category } from '../catalog/entities/category.entity';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { OnlineStore } from './entities/online-store.entity';
import { OnlineStoreService } from './online-store.service';
import { PublicCatalogService } from './public-catalog.service';
import {
  OnlineStoreController,
  PublicStoreController,
} from './store.controllers';

/** Tienda en línea: configuración y catálogo público (B7). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      OnlineStore,
      Business,
      Branch,
      PaymentMethod,
      Category,
    ]),
    CatalogModule,
  ],
  controllers: [OnlineStoreController, PublicStoreController],
  providers: [OnlineStoreService, PublicCatalogService],
  exports: [OnlineStoreService, PublicCatalogService],
})
export class StoreModule {}
