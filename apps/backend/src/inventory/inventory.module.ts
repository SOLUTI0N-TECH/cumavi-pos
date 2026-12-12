import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BusinessModule } from '../business/business.module';
import { CatalogModule } from '../catalog/catalog.module';
import { SuppliersModule } from '../purchases/suppliers/suppliers.module';
import { BranchStock } from './entities/branch-stock.entity';
import { StockBatch } from './entities/stock-batch.entity';
import { StockMovement } from './entities/stock-movement.entity';
import { StockTransferLine } from './entities/stock-transfer-line.entity';
import { StockTransfer } from './entities/stock-transfer.entity';
import { InventoryController } from './inventory.controller';
import { StockAlertsService } from './stock-alerts.service';
import { StockMovementsService } from './stock-movements.service';
import { StockQueriesService } from './stock-queries.service';
import { StockModule } from './stock.module';
import { TransfersService } from './transfers.service';

/** Ingresos, ajustes, historial, stock por sucursal y transferencias (B3). */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      BranchStock,
      StockBatch,
      StockMovement,
      StockTransfer,
      StockTransferLine,
    ]),
    StockModule,
    CatalogModule,
    BusinessModule,
    SuppliersModule,
  ],
  controllers: [InventoryController],
  providers: [
    StockMovementsService,
    TransfersService,
    StockQueriesService,
    StockAlertsService,
  ],
})
export class InventoryModule {}
