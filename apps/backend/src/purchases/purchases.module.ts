import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessModule } from '../business/business.module';
import { CatalogModule } from '../catalog/catalog.module';
import { StockModule } from '../inventory/stock.module';
import { PurchaseOrderLine } from './purchase-orders/entities/purchase-order-line.entity';
import { PurchaseOrder } from './purchase-orders/entities/purchase-order.entity';
import {
  PurchaseReceipt,
  PurchaseReceiptLine,
} from './purchase-orders/entities/purchase-receipt.entity';
import { PurchaseOrdersController } from './purchase-orders/purchase-orders.controller';
import { PurchaseOrdersService } from './purchase-orders/purchase-orders.service';
import { SuppliersModule } from './suppliers/suppliers.module';

/** Compras (B9): proveedores, órdenes de compra, recepciones y pagos. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      PurchaseOrder,
      PurchaseOrderLine,
      PurchaseReceipt,
      PurchaseReceiptLine,
    ]),
    SuppliersModule,
    StockModule,
    CatalogModule,
    BusinessModule,
  ],
  controllers: [PurchaseOrdersController],
  providers: [PurchaseOrdersService],
  exports: [SuppliersModule],
})
export class PurchasesModule {}
