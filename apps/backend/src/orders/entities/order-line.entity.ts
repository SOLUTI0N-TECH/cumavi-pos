import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Order } from './order.entity';

/** Línea del pedido con snapshot del producto y del precio. */
@Entity({ name: 'order_lines' })
@Index('UQ_order_lines_order_position', ['order_id', 'position'], {
  unique: true,
})
@Check('CHK_order_lines_quantity', 'quantity > 0')
export class OrderLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  order_id: string;

  @ManyToOne(() => Order, (order) => order.lines, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'order_id',
    foreignKeyConstraintName: 'FK_order_lines_order',
  })
  order: Order;

  @Column({ type: 'integer' })
  position: number;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'uuid' })
  variant_id: string;

  @Column({ type: 'varchar', length: 120 })
  product_name: string;

  @Column({ type: 'varchar', length: 120, nullable: true })
  variant_label: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unit_price: string;

  @Column({ type: 'integer' })
  quantity: number;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  line_total: string;
}
