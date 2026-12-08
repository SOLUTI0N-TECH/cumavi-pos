import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PaymentMethod } from '../../payments/entities/payment-method.entity';
import type { PaymentMethodType } from '../../payments/payment-method.constants';
import { Sale } from './sale.entity';

/**
 * Pago de una venta (pago dividido). `amount` es lo que se aplica a la venta;
 * `tendered` y `change` solo en efectivo.
 */
@Entity({ name: 'sale_payments' })
@Index('IDX_sale_payments_sale', ['sale_id'])
@Check('CHK_sale_payments_amount', 'amount > 0')
@Check(
  'CHK_sale_payments_change',
  '(change IS NULL OR is_cash) AND (tendered IS NULL OR tendered >= amount)',
)
export class SalePayment {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  sale_id: string;

  @ManyToOne(() => Sale, (sale) => sale.payments, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'sale_id',
    foreignKeyConstraintName: 'FK_sale_payments_sale',
  })
  sale: Sale;

  @Column({ type: 'uuid' })
  payment_method_id: string;

  @ManyToOne(() => PaymentMethod, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'payment_method_id',
    foreignKeyConstraintName: 'FK_sale_payments_method',
  })
  payment_method: PaymentMethod;

  @Column({ type: 'integer' })
  position: number;

  @Column({ type: 'varchar', length: 15 })
  method_type: PaymentMethodType;

  @Column({ type: 'varchar', length: 40 })
  method_name: string;

  @Column({ type: 'boolean' })
  is_cash: boolean;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  tendered: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  change: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  reference: string | null;
}
