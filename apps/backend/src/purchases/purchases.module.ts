import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessModule } from '../business/business.module';
import { CashModule } from '../cash/cash.module';
import { CatalogModule } from '../catalog/catalog.module';
import { StockModule } from '../inventory/stock.module';
import { PaymentsModule } from '../payments/payments.module';
import { PurchaseOrderLine } from './purchase-orders/entities/purchase-order-line.entity';
import { PurchaseOrder } from './purchase-orders/entities/purchase-order.entity';
import { PurchasePayment } from './purchase-orders/entities/purchase-payment.entity';
import {
  PurchaseReceipt,
  PurchaseReceiptLine,
} from './purchase-orders/entities/purchase-receipt.entity';
import {
  PayablesController,
  PurchaseOrdersController,
} from './purchase-orders/purchase-orders.controller';
import { PurchaseOrdersService } from './purchase-orders/purchase-orders.service';
import { PurchasePaymentsService } from './purchase-orders/purchase-payments.service';
import { SuppliersModule } from './suppliers/suppliers.module';

/** Compras (B9): proveedores, órdenes de compra, recepciones y pagos. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      PurchaseOrder,
      PurchaseOrderLine,
      PurchaseReceipt,
      PurchaseReceiptLine,
      PurchasePayment,
    ]),
    SuppliersModule,
    StockModule,
    CatalogModule,
    BusinessModule,
    CashModule,
    PaymentsModule,
  ],
  controllers: [PurchaseOrdersController, PayablesController],
  providers: [PurchaseOrdersService, PurchasePaymentsService],
  exports: [SuppliersModule],
})
export class PurchasesModule {}
