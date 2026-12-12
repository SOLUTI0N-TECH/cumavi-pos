import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { Order, type OrderStatus } from './order.entity';

/** Historial del pedido: cambios de estado y ediciones (ECO-R8, ECO-R10). */
@Entity({ name: 'order_status_history' })
@Index('IDX_order_status_history_order', ['order_id', 'created_at'])
export class OrderStatusChange {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  order_id: string;

  @ManyToOne(() => Order, (order) => order.history, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'order_id',
    foreignKeyConstraintName: 'FK_order_status_history_order',
  })
  order: Order;

  @Column({ type: 'varchar', length: 12, nullable: true })
  from_status: OrderStatus | null;

  @Column({ type: 'varchar', length: 12 })
  to_status: OrderStatus;

  /** Null: el cliente desde la web. */
  @Column({ type: 'uuid', nullable: true })
  user_id: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  user_name: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Edición de líneas o envío (el estado no cambia). */
  @Column({ type: 'boolean', default: false })
  is_edit: boolean;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
