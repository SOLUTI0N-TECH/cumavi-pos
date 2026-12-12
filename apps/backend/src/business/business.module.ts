import { Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { Category } from '../catalog/entities/category.entity';
import { PaymentMethod } from '../payments/entities/payment-method.entity';
import { TeamModule } from '../team/team.module';
import { BranchesController } from './branches.controller';
import { BranchesService } from './branches.service';
import { BusinessesController } from './businesses.controller';
import { BusinessesService } from './businesses.service';
import { CashRegistersService } from './cash-registers.service';
import { BranchOpeningHour } from './entities/branch-opening-hour.entity';
import { Branch } from './entities/branch.entity';
import { BusinessSettings } from './entities/business-settings.entity';
import { Business } from './entities/business.entity';
import { CashRegister } from './entities/cash-register.entity';

/** Negocio, sucursales, horarios y cajas. */
@Module({
  imports: [
    TypeOrmModule.forFeature([
      Business,
      BusinessSettings,
      Branch,
      BranchOpeningHour,
      CashRegister,
      // El registro crea las categorías y los métodos de pago iniciales.
      Category,
      PaymentMethod,
    ]),
    TeamModule,
  ],
  controllers: [BusinessesController, BranchesController],
  providers: [BusinessesService, BranchesService, CashRegistersService],
  exports: [BusinessesService, BranchesService],
})
export class BusinessModule {}
