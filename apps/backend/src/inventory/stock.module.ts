import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BranchStock } from './entities/branch-stock.entity';
import { StockMovement } from './entities/stock-movement.entity';
import { CostService } from './cost.service';
import { StockService } from './stock.service';

/**
 * `StockService`, la única vía de escritura del stock, y `CostService`, que
 * actualiza el costo al recibir mercadería.
 */
@Module({
  imports: [TypeOrmModule.forFeature([BranchStock, StockMovement])],
  providers: [StockService, CostService],
  exports: [StockService, CostService],
})
export class StockModule {}
