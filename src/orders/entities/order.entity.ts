import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Branch } from '../../business/entities/branch.entity';
import { Customer } from '../../customers/entities/customer.entity';
import type { PaymentMethodType } from '../../payments/payment-method.constants';
import { OrderLine } from './order-line.entity';
import { OrderStatusChange } from './order-status-change.entity';

export const ORDER_STATUSES = [
  'new',
  'confirmed',
  'ready',
  'delivered',
  'cancelled',
] as const;
export type OrderStatus = (typeof ORDER_STATUSES)[number];
export type Fulfillment = 'pickup' | 'delivery';

/**
 * Pedido de la tienda en línea (docs/modulos/ecommerce.md). El id lo genera
 * la web (reintentos sin duplicar); se cobra como venta desde el POS.
 */
@Entity({ name: 'orders' })
@Index('UQ_orders_business_number', ['business_id', 'number'], {
  unique: true,
})
@Index('UQ_orders_public_token', ['public_token'], { unique: true })
@Index('IDX_orders_branch_status', ['branch_id', 'status', 'created_at'])
@Index('IDX_orders_phone_created', ['customer_phone_e164', 'created_at'])
@Check(
  'CHK_orders_status',
  `status IN ('new', 'confirmed', 'ready', 'delivered', 'cancelled')`,
)
@Check('CHK_orders_fulfillment', `fulfillment IN ('pickup', 'delivery')`)
@Check('CHK_orders_amounts', 'delivery_fee >= 0 AND total >= 0')
export class Order extends TimestampedEntity {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_orders_branch',
  })
  branch: Branch;

  @Column({ type: 'integer' })
  number: number;

  @Column({ type: 'varchar', length: 12, default: 'new' })
  status: OrderStatus;

  @Column({ type: 'varchar', length: 10 })
  fulfillment: Fulfillment;

  @Column({ type: 'varchar', length: 120 })
  customer_name: string;

  @Column({ type: 'varchar', length: 15 })
  customer_phone_e164: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  delivery_address: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  customer_note: string | null;

  @Column({ type: 'uuid', nullable: true })
  customer_id: string | null;

  @ManyToOne(() => Customer, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'customer_id',
    foreignKeyConstraintName: 'FK_orders_customer',
  })
  customer: Customer | null;

  @Column({ type: 'uuid' })
  payment_method_id: string;

  @Column({ type: 'varchar', length: 40 })
  payment_method_name: string;

  @Column({ type: 'varchar', length: 15 })
  payment_method_type: PaymentMethodType;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  subtotal: string;

  /** Costo de envío manual (v1), lo fija el negocio al confirmar. */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  delivery_fee: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  total: string;

  /** Para consultar el estado sin cuenta (`/pedido/<token>`). */
  @Column({ type: 'varchar', length: 32 })
  public_token: string;

  /** Anti-abuso (ECO-R11): hash de la IP, nunca la IP. */
  @Column({ type: 'varchar', length: 64, nullable: true })
  ip_hash: string | null;

  @Column({ type: 'varchar', length: 20, default: 'web' })
  source: 'web';

  /** Venta con la que se cobró (ECO-R9). */
  @Column({ type: 'uuid', nullable: true })
  sale_id: string | null;

  @Column({ type: 'text', nullable: true })
  cancel_reason: string | null;

  @OneToMany(() => OrderLine, (line) => line.order)
  lines: OrderLine[];

  @OneToMany(() => OrderStatusChange, (change) => change.order)
  history: OrderStatusChange[];
}
