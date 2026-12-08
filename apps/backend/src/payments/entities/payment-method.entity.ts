import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Business } from '../../business/entities/business.entity';
import type { PaymentMethodType } from '../payment-method.constants';

/**
 * Método de pago configurable del negocio (docs/modulos/metodos-de-pago.md).
 * Se crean en el registro; el CRUD está en `PaymentMethodsService` (B4).
 */
@Entity({ name: 'payment_methods' })
@Index('UQ_payment_methods_business_name', ['business_id', 'name_normalized'], {
  unique: true,
  where: 'deleted_at IS NULL',
})
@Check(
  'CHK_payment_methods_type',
  `type IN ('cash', 'qr', 'card', 'bank_transfer', 'other')`,
)
@Check('CHK_payment_methods_cash', `is_cash = (type = 'cash')`)
export class PaymentMethod extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_payment_methods_business',
  })
  business: Business;

  @Column({ type: 'varchar', length: 15 })
  type: PaymentMethodType;

  @Column({ type: 'varchar', length: 40 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  name_normalized: string;

  /** Solo el efectivo afecta la caja. */
  @Column({ type: 'boolean', default: false })
  is_cash: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: true })
  show_online: boolean;

  @Column({ type: 'boolean', default: false })
  requires_reference: boolean;

  /** Texto para el cliente web (ej. cuenta bancaria). */
  @Column({ type: 'text', nullable: true })
  details: string | null;

  @Column({ type: 'uuid', nullable: true })
  qr_file_id: string | null;

  @Column({ type: 'integer', default: 0 })
  sort_order: number;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;
}
