import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { CashMovement } from '../../../cash/entities/cash-movement.entity';
import { PaymentMethod } from '../../../payments/entities/payment-method.entity';
import { PurchaseOrder } from './purchase-order.entity';

/**
 * Un abono al proveedor (COM-R7). El id lo genera la app; con "pagar desde
 * caja" queda enlazado a la salida de efectivo que generó (COM-R8). Solo
 * inserción.
 */
@Entity({ name: 'purchase_payments' })
@Index('IDX_purchase_payments_order', ['purchase_order_id'])
@Check('CHK_purchase_payments_amount', 'amount > 0')
export class PurchasePayment {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'purchase_order_id',
    foreignKeyConstraintName: 'FK_purchase_payments_order',
  })
  order: PurchaseOrder;

  @Column({ type: 'uuid' })
  payment_method_id: string;

  @ManyToOne(() => PaymentMethod, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'payment_method_id',
    foreignKeyConstraintName: 'FK_purchase_payments_method',
  })
  payment_method: PaymentMethod;

  /** Snapshot del nombre del método. */
  @Column({ type: 'varchar', length: 60 })
  method_name: string;

  @Column({ type: 'boolean' })
  is_cash: boolean;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @CreateDateColumn({ type: 'timestamptz' })
  paid_at: Date;

  @Column({ type: 'varchar', length: 120, nullable: true })
  reference: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'uuid' })
  user_id: string;

  /** Salida de efectivo, si se pagó desde caja. */
  @Column({ type: 'uuid', nullable: true })
  cash_movement_id: string | null;

  @ManyToOne(() => CashMovement, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({
    name: 'cash_movement_id',
    foreignKeyConstraintName: 'FK_purchase_payments_cash_movement',
  })
  cash_movement: CashMovement | null;
}
