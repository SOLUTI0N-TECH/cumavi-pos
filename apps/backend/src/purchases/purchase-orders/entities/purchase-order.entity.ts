import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../../common/database/base.entity';
import { Branch } from '../../../business/entities/branch.entity';
import { Business } from '../../../business/entities/business.entity';
import { Supplier } from '../../suppliers/entities/supplier.entity';
import { PurchaseOrderLine } from './purchase-order-line.entity';

export const PURCHASE_STATUSES = [
  'draft',
  'confirmed',
  'partially_received',
  'received',
  'cancelled',
] as const;
export type PurchaseStatus = (typeof PURCHASE_STATUSES)[number];

export const PURCHASE_PAYMENT_STATUSES = ['unpaid', 'partial', 'paid'] as const;
export type PurchasePaymentStatus = (typeof PURCHASE_PAYMENT_STATUSES)[number];

/**
 * Orden de compra (compras.md): borrador → confirmada → parcialmente
 * recibida → recibida, o cancelada. Al confirmar se congelan líneas y
 * totales (COM-R1).
 */
@Entity({ name: 'purchase_orders' })
@Unique('UQ_purchase_orders_business_number', ['business_id', 'number'])
@Index('IDX_purchase_orders_business_created', ['business_id', 'created_at'])
@Index('IDX_purchase_orders_supplier', ['supplier_id'])
@Check(
  'CHK_purchase_orders_status',
  `status IN ('draft', 'confirmed', 'partially_received', 'received', 'cancelled')`,
)
@Check(
  'CHK_purchase_orders_payment_status',
  `payment_status IN ('unpaid', 'partial', 'paid')`,
)
@Check(
  'CHK_purchase_orders_amounts',
  'subtotal >= 0 AND discount_amount >= 0 AND tax_amount >= 0 AND total >= 0 AND paid_amount >= 0 AND received_amount >= 0',
)
export class PurchaseOrder extends TimestampedEntity {
  /** Generado por la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_purchase_orders_business',
  })
  business: Business;

  /** Sucursal destino: donde entra la mercadería. */
  @Column({ type: 'uuid' })
  branch_id: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_purchase_orders_branch',
  })
  branch: Branch;

  @Column({ type: 'uuid' })
  supplier_id: string;

  @ManyToOne(() => Supplier, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'supplier_id',
    foreignKeyConstraintName: 'FK_purchase_orders_supplier',
  })
  supplier: Supplier;

  @Column({ type: 'integer' })
  number: number;

  @Column({ type: 'varchar', length: 20, default: 'draft' })
  status: PurchaseStatus;

  @Column({ type: 'varchar', length: 10, default: 'unpaid' })
  payment_status: PurchasePaymentStatus;

  @Column({ type: 'date', nullable: true })
  expected_date: string | null;

  /** Vencimiento del pago (cuentas por pagar). */
  @Column({ type: 'date', nullable: true })
  due_date: string | null;

  /** Σ total de las líneas. */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  subtotal: string;

  /** Descuento global. */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  discount_amount: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  tax_amount: string;

  /** subtotal − descuento + impuesto (COM-R2). */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  total: string;

  /** Valor de lo recibido, con descuentos e impuesto prorrateados. */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  received_amount: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  paid_amount: string;

  /** Cancelada con recepciones: lo pendiente quedó cerrado (COM-R6). */
  @Column({ type: 'boolean', default: false })
  closed_with_pending: boolean;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'uuid' })
  created_by: string;

  @Column({ type: 'timestamptz', nullable: true })
  confirmed_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  confirmed_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  cancelled_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  cancelled_by: string | null;

  @Column({ type: 'varchar', length: 300, nullable: true })
  cancel_reason: string | null;

  @OneToMany(() => PurchaseOrderLine, (line) => line.order)
  lines: PurchaseOrderLine[];
}
