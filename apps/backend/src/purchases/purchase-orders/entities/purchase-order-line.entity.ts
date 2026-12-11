import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ProductVariant } from '../../../catalog/entities/product-variant.entity';
import { PurchaseOrder } from './purchase-order.entity';

/**
 * Línea de una orden de compra. `allocated_total` es su parte del total de
 * la orden (descuento global e impuesto prorrateados); dividido entre la
 * cantidad da el costo efectivo que entra al inventario (COM-R4).
 */
@Entity({ name: 'purchase_order_lines' })
@Unique('UQ_purchase_order_lines_variant', ['purchase_order_id', 'variant_id'])
// Lista de reposición: último proveedor y lo que viene en camino por variante.
@Index('IDX_purchase_order_lines_variant', ['variant_id'])
@Check('CHK_purchase_order_lines_ordered', 'quantity_ordered > 0')
@Check(
  'CHK_purchase_order_lines_received',
  'quantity_received >= 0 AND quantity_received <= quantity_ordered',
)
@Check(
  'CHK_purchase_order_lines_amounts',
  'unit_cost >= 0 AND discount_amount >= 0 AND line_total >= 0 AND allocated_total >= 0 AND unit_cost_effective >= 0',
)
export class PurchaseOrderLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, (order) => order.lines, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'purchase_order_id',
    foreignKeyConstraintName: 'FK_purchase_order_lines_order',
  })
  order: PurchaseOrder;

  /** Orden en el formulario. */
  @Column({ type: 'integer' })
  position: number;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'uuid' })
  variant_id: string;

  @ManyToOne(() => ProductVariant, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_purchase_order_lines_variant',
  })
  variant: ProductVariant;

  @Column({ type: 'varchar', length: 120 })
  product_name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  variant_label: string | null;

  @Column({ type: 'integer' })
  quantity_ordered: number;

  @Column({ type: 'integer', default: 0 })
  quantity_received: number;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unit_cost: string;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  discount_amount: string;

  /** cantidad × costo − descuento de línea. */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  line_total: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  allocated_total: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unit_cost_effective: string;
}
