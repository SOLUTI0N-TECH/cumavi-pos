import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CatalogModule } from '../catalog/catalog.module';
import { ProductVariant } from '../catalog/entities/product-variant.entity';
import { Product } from '../catalog/entities/product.entity';
import { CustomersModule } from '../customers/customers.module';
import { StockModule } from '../inventory/stock.module';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { SalesModule } from '../sales/sales.module';
import { StoreModule } from '../store/store.module';
import { OrderLine } from './entities/order-line.entity';
import { OrderStatusChange } from './entities/order-status-change.entity';
import { Order } from './entities/order.entity';
import { OrdersController, PublicOrdersController } from './orders.controllers';
import { OrdersService } from './orders.service';
import { PublicOrdersService } from './public-orders.service';

/** Pedidos en línea: creación pública, bandeja y cobro (B7). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Order,
      OrderLine,
      OrderStatusChange,
      Product,
      ProductVariant,
      PaymentMethod,
    ]),
    StoreModule,
    CatalogModule,
    StockModule,
    CustomersModule,
    SalesModule,
  ],
  controllers: [OrdersController, PublicOrdersController],
  providers: [OrdersService, PublicOrdersService],
})
export class OrdersModule {}
