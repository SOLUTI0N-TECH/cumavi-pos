import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Sale } from './sale.entity';

/** Línea de venta con snapshot del producto, del precio y del costo. */
@Entity({ name: 'sale_lines' })
@Index('UQ_sale_lines_sale_position', ['sale_id', 'position'], {
  unique: true,
})
@Check('CHK_sale_lines_quantity', 'quantity > 0')
@Check(
  'CHK_sale_lines_returned',
  'returned_quantity >= 0 AND returned_quantity <= quantity',
)
export class SaleLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  sale_id: string;

  @ManyToOne(() => Sale, (sale) => sale.lines, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'sale_id',
    foreignKeyConstraintName: 'FK_sale_lines_sale',
  })
  sale: Sale;

  @Column({ type: 'integer' })
  position: number;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'uuid' })
  variant_id: string;

  @Column({ type: 'varchar', length: 120 })
  product_name: string;

  /** "Rojo · 40"; null en productos simples. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  variant_label: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unit_price: string;

  @Column({ type: 'integer' })
  quantity: number;

  /** unit_price × quantity. */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  line_subtotal: string;

  /** Parte del descuento global (prorrateo por mayor residuo). */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  discount_amount: string;

  /** line_subtotal − discount_amount. */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  line_total: string;

  /** Costo vigente al vender (VEN-R7). */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unit_cost: string;

  @Column({ type: 'integer', default: 0 })
  returned_quantity: number;
}
