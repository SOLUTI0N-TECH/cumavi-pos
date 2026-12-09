import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { PurchaseOrderLine } from './purchase-order-line.entity';
import { PurchaseOrder } from './purchase-order.entity';

/**
 * Una entrega del proveedor (recepción parcial o total). El id lo genera la
 * app; cada línea genera un movimiento `purchase` en la sucursal destino.
 */
@Entity({ name: 'purchase_receipts' })
@Index('IDX_purchase_receipts_order', ['purchase_order_id'])
export class PurchaseReceipt {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  purchase_order_id: string;

  @ManyToOne(() => PurchaseOrder, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'purchase_order_id',
    foreignKeyConstraintName: 'FK_purchase_receipts_order',
  })
  order: PurchaseOrder;

  @Column({ type: 'uuid' })
  branch_id: string;

  @Column({ type: 'uuid' })
  received_by: string;

  @CreateDateColumn({ type: 'timestamptz' })
  received_at: Date;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @OneToMany(() => PurchaseReceiptLine, (line) => line.receipt)
  lines: PurchaseReceiptLine[];
}

@Entity({ name: 'purchase_receipt_lines' })
@Index('IDX_purchase_receipt_lines_receipt', ['receipt_id'])
@Check('CHK_purchase_receipt_lines_quantity', 'quantity > 0')
export class PurchaseReceiptLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  receipt_id: string;

  @ManyToOne(() => PurchaseReceipt, (receipt) => receipt.lines, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'receipt_id',
    foreignKeyConstraintName: 'FK_purchase_receipt_lines_receipt',
  })
  receipt: PurchaseReceipt;

  @Column({ type: 'uuid' })
  order_line_id: string;

  @ManyToOne(() => PurchaseOrderLine, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'order_line_id',
    foreignKeyConstraintName: 'FK_purchase_receipt_lines_order_line',
  })
  order_line: PurchaseOrderLine;

  @Column({ type: 'integer' })
  quantity: number;

  /** Costo efectivo con el que entró (COM-R4). */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  unit_cost: string;
}
