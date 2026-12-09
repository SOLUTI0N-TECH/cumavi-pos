import { Module } from '@nestjs/common';
import { SuppliersModule } from './suppliers/suppliers.module';

/** Compras (B9): proveedores, órdenes de compra, recepciones y pagos. */
@Module({
  imports: [SuppliersModule],
  exports: [SuppliersModule],
})
export class PurchasesModule {}
