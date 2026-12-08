import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { BranchStock } from './entities/branch-stock.entity';
import { StockMovement } from './entities/stock-movement.entity';
import { StockService } from './stock.service';

/** `StockService`, la única vía de escritura del stock. */
@Module({
  imports: [TypeOrmModule.forFeature([BranchStock, StockMovement])],
  providers: [StockService],
  exports: [StockService],
})
export class StockModule {}
