import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CashModule } from '../cash/cash.module';
import { CatalogModule } from '../catalog/catalog.module';
import { CustomersModule } from '../customers/customers.module';
import { StockModule } from '../inventory/stock.module';
import { PaymentsModule } from '../payments/payments.module';
import { SaleLine } from './entities/sale-line.entity';
import { SalePayment } from './entities/sale-payment.entity';
import { SaleReturnLine } from './entities/sale-return-line.entity';
import { SaleReturn } from './entities/sale-return.entity';
import { Sale } from './entities/sale.entity';
import { SaleCorrectionsService } from './sale-corrections.service';
import { CustomerSalesController, SalesController } from './sales.controller';
import { SalesQueriesService } from './sales-queries.service';
import { SalesService } from './sales.service';

/** Ventas, anulaciones, devoluciones, resumen y comprobante (B5). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Sale,
      SaleLine,
      SalePayment,
      SaleReturn,
      SaleReturnLine,
    ]),
    CatalogModule,
    StockModule,
    PaymentsModule,
    CashModule,
    CustomersModule,
  ],
  controllers: [SalesController, CustomerSalesController],
  providers: [SalesService, SaleCorrectionsService, SalesQueriesService],
  exports: [SalesService, SalesQueriesService],
})
export class SalesModule {}
