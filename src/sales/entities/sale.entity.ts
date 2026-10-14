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
import { CashSession } from '../../cash/entities/cash-session.entity';
import { Customer } from '../../customers/entities/customer.entity';
import { SaleLine } from './sale-line.entity';
import { SalePayment } from './sale-payment.entity';
import { SaleReturn } from './sale-return.entity';

export const SALE_STATUSES = [
  'completed',
  'cancelled',
  'partially_returned',
  'returned',
] as const;
export type SaleStatus = (typeof SALE_STATUSES)[number];

export type SaleChannel = 'pos' | 'online_order';

/**
 * Venta de mostrador (docs/modulos/ventas.md). Totales, precios y costo los
 * fija el servidor; los snapshots no cambian si el catálogo cambia después.
 */
@Entity({ name: 'sales' })
@Index('UQ_sales_branch_number', ['branch_id', 'number'], { unique: true })
@Index('UQ_sales_order', ['order_id'], {
  unique: true,
  where: 'order_id IS NOT NULL',
})
@Index('IDX_sales_business_sold_at', ['business_id', 'sold_at'])
@Index('IDX_sales_cash_session', ['cash_session_id'])
@Index('IDX_sales_customer', ['customer_id'])
@Check(
  'CHK_sales_status',
  `status IN ('completed', 'cancelled', 'partially_returned', 'returned')`,
)
@Check('CHK_sales_channel', `channel IN ('pos', 'online_order')`)
@Check(
  'CHK_sales_amounts',
  'subtotal >= 0 AND discount_amount >= 0 AND discount_amount <= subtotal AND delivery_fee >= 0 AND total >= 0',
)
export class Sale extends TimestampedEntity {
  /** Generado por la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_sales_branch',
  })
  branch: Branch;

  /** Null solo con `allow_sale_without_session`. */
  @Column({ type: 'uuid', nullable: true })
  cash_register_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  cash_session_id: string | null;

  @ManyToOne(() => CashSession, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({
    name: 'cash_session_id',
    foreignKeyConstraintName: 'FK_sales_cash_session',
  })
  cash_session: CashSession | null;

  @Column({ type: 'integer' })
  number: number;

  @Column({ type: 'varchar', length: 15, default: 'pos' })
  channel: SaleChannel;

  /** Cliente opcional (B6). */
  @Column({ type: 'uuid', nullable: true })
  customer_id: string | null;

  @ManyToOne(() => Customer, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({
    name: 'customer_id',
    foreignKeyConstraintName: 'FK_sales_customer',
  })
  customer: Customer | null;

  /** Pedido en línea cobrado (B7). */
  @Column({ type: 'uuid', nullable: true })
  order_id: string | null;

  @Column({ type: 'varchar', length: 20, default: 'completed' })
  status: SaleStatus;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  subtotal: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  discount_amount: string;

  /** Costo de envío del pedido en línea (no se reembolsa). */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  delivery_fee: string;

  /** subtotal − descuento + envío. */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  total: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  total_cost: string;

  /** Σ entregado por el cliente (efectivo con cambio + otros métodos). */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount_received: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  change_amount: string;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'uuid' })
  cashier_user_id: string;

  @Column({ type: 'varchar', length: 120 })
  cashier_name: string;

  /** Reloj del dispositivo; reportes y "hoy" usan esta fecha (VEN-R12). */
  @Column({ type: 'timestamptz' })
  sold_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  cancelled_by: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  cancelled_by_name: string | null;

  @Column({ type: 'text', nullable: true })
  cancel_reason: string | null;

  @OneToMany(() => SaleLine, (line) => line.sale)
  lines: SaleLine[];

  @OneToMany(() => SalePayment, (payment) => payment.sale)
  payments: SalePayment[];

  @OneToMany(() => SaleReturn, (ret) => ret.sale)
  returns: SaleReturn[];
}
