import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

export type StockBatchKind = 'receipt' | 'adjustment';

/**
 * Agrupa las líneas de un "Ingreso de mercadería" o de un ajuste. El id lo
 * genera la app (reintentos sin duplicar).
 */
@Entity({ name: 'stock_batches' })
@Index('IDX_stock_batches_branch', ['business_id', 'branch_id', 'created_at'])
@Check('CHK_stock_batches_kind', `kind IN ('receipt', 'adjustment')`)
export class StockBatch {
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @Column({ type: 'varchar', length: 15 })
  kind: StockBatchKind;

  @Column({ type: 'varchar', length: 120, nullable: true })
  supplier_name: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'uuid' })
  user_id: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
