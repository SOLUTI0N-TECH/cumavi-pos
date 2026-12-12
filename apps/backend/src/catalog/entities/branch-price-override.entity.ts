import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Branch } from '../../business/entities/branch.entity';
import { Product } from './product.entity';
import { ProductVariant } from './product-variant.entity';

/**
 * Precio propio de una sucursal para un producto (todas sus variantes) o
 * para una variante (PRO-R9).
 */
@Entity({ name: 'branch_price_overrides' })
@Index('UQ_branch_prices_branch_product', ['branch_id', 'product_id'], {
  unique: true,
  where: 'variant_id IS NULL',
})
@Index('UQ_branch_prices_branch_variant', ['branch_id', 'variant_id'], {
  unique: true,
  where: 'variant_id IS NOT NULL',
})
@Check('CHK_branch_prices_price', 'price > 0')
export class BranchPriceOverride extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @ManyToOne(() => Branch, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_branch_prices_branch',
  })
  branch: Branch;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_branch_prices_product',
  })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  variant_id: string | null;

  @ManyToOne(() => ProductVariant, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_branch_prices_variant',
  })
  variant: ProductVariant | null;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  price: string;
}
