import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ProductVariant } from '../../catalog/entities/product-variant.entity';
import { StockTransfer } from './stock-transfer.entity';

/** Línea de una transferencia; enviado − recibido = faltante en tránsito. */
@Entity({ name: 'stock_transfer_lines' })
@Unique('UQ_stock_transfer_lines_variant', ['transfer_id', 'variant_id'])
@Check('CHK_stock_transfer_lines_sent', 'quantity_sent > 0')
@Check(
  'CHK_stock_transfer_lines_received',
  'quantity_received IS NULL OR (quantity_received >= 0 AND quantity_received <= quantity_sent)',
)
export class StockTransferLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  transfer_id: string;

  @ManyToOne(() => StockTransfer, (transfer) => transfer.lines, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'transfer_id',
    foreignKeyConstraintName: 'FK_stock_transfer_lines_transfer',
  })
  transfer: StockTransfer;

  @Column({ type: 'uuid' })
  variant_id: string;

  @ManyToOne(() => ProductVariant, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_stock_transfer_lines_variant',
  })
  variant: ProductVariant;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'varchar', length: 120 })
  product_name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  variant_label: string | null;

  @Column({ type: 'integer' })
  quantity_sent: number;

  @Column({ type: 'integer', nullable: true })
  quantity_received: number | null;
}
