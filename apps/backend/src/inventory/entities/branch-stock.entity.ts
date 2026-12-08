import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Branch } from '../../business/entities/branch.entity';
import { ProductVariant } from '../../catalog/entities/product-variant.entity';

/**
 * Stock de una variante en una sucursal. Filas perezosas (no existe = 0).
 * Solo `StockService.apply` la modifica.
 */
@Entity({ name: 'branch_stock' })
@Index('IDX_branch_stock_product', ['branch_id', 'product_id'])
@Index('IDX_branch_stock_variant', ['variant_id'])
@Check('CHK_branch_stock_quantity', 'quantity >= 0')
@Check('CHK_branch_stock_min', 'min_stock IS NULL OR min_stock >= 0')
export class BranchStock {
  @PrimaryColumn('uuid')
  branch_id: string;

  @PrimaryColumn('uuid')
  variant_id: string;

  @ManyToOne(() => Branch, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_branch_stock_branch',
  })
  branch: Branch;

  @ManyToOne(() => ProductVariant, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_branch_stock_variant',
  })
  variant: ProductVariant;

  @Column({ type: 'uuid' })
  business_id: string;

  /** Copia de `product_variants.product_id` para sumar por producto. */
  @Column({ type: 'uuid' })
  product_id: string;

  @Column({ type: 'integer', default: 0 })
  quantity: number;

  /** Stock mínimo (B10). */
  @Column({ type: 'integer', nullable: true })
  min_stock: number | null;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
