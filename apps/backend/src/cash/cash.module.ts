import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { CashRegister } from '../business/entities/cash-register.entity';
import { CashMovementsService } from './cash-movements.service';
import { CashSessionsService } from './cash-sessions.service';
import { CashSummaryService } from './cash-summary.service';
import { CashController } from './cash.controller';
import { CashMovement } from './entities/cash-movement.entity';
import { CashSession } from './entities/cash-session.entity';

/** Sesiones de caja, entradas y salidas, resumen y cierre (B4). */
@Module({
  imports: [
    TypeOrmModule.forFeature([CashSession, CashMovement, CashRegister]),
  ],
  controllers: [CashController],
  providers: [CashSessionsService, CashMovementsService, CashSummaryService],
  exports: [CashSessionsService, CashSummaryService, CashMovementsService],
})
export class CashModule {}
