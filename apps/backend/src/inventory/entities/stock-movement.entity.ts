import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const STOCK_MOVEMENT_TYPES = [
  'initial',
  'purchase',
  'adjustment',
  'sale',
  'cancellation',
  'return',
  'transfer_out',
  'transfer_in',
] as const;
export type StockMovementType = (typeof STOCK_MOVEMENT_TYPES)[number];

export const ADJUSTMENT_REASONS = [
  'count',
  'damage',
  'loss',
  'other',
  'variant_removed',
] as const;
export type AdjustmentReason = (typeof ADJUSTMENT_REASONS)[number];

export const STOCK_SOURCE_TYPES = [
  'product',
  'batch',
  'sale',
  'sale_return',
  'purchase_receipt',
  'transfer',
  'inventory_count',
] as const;
export type StockSourceType = (typeof STOCK_SOURCE_TYPES)[number];

const list = (values: readonly string[]) =>
  values.map((value) => `'${value}'`).join(', ');

/**
 * Libro de movimientos de stock: solo inserción. Copia el nombre del
 * producto, el label de la variante y el usuario para que el historial no
 * cambie si se renombran (INV-R9).
 */
@Entity({ name: 'stock_movements' })
@Index('IDX_stock_movements_branch_created', [
  'business_id',
  'branch_id',
  'created_at',
])
@Index('IDX_stock_movements_variant_created', ['variant_id', 'created_at'])
@Index('IDX_stock_movements_product_created', ['product_id', 'created_at'])
@Index('IDX_stock_movements_source', ['source_type', 'source_id'])
@Check('CHK_stock_movements_delta', 'delta <> 0')
@Check('CHK_stock_movements_stock_after', 'stock_after >= 0')
@Check('CHK_stock_movements_type', `type IN (${list(STOCK_MOVEMENT_TYPES)})`)
@Check(
  'CHK_stock_movements_reason',
  `reason IS NULL OR reason IN (${list(ADJUSTMENT_REASONS)})`,
)
export class StockMovement {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'uuid' })
  variant_id: string;

  @Column({ type: 'uuid', nullable: true })
  batch_id: string | null;

  @Column({ type: 'integer' })
  delta: number;

  @Column({ type: 'integer' })
  stock_after: number;

  @Column({ type: 'varchar', length: 20 })
  type: StockMovementType;

  @Column({ type: 'varchar', length: 20, nullable: true })
  reason: AdjustmentReason | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  unit_cost: string | null;

  @Column({ type: 'varchar', length: 20 })
  source_type: StockSourceType;

  @Column({ type: 'uuid', nullable: true })
  source_id: string | null;

  @Column({ type: 'varchar', length: 120 })
  product_name: string;

  @Column({ type: 'varchar', length: 200, nullable: true })
  variant_label: string | null;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 120 })
  user_name: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
