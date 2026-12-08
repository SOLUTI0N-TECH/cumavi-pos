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
import { Product } from './product.entity';
import { ProductVariant } from './product-variant.entity';

export type ProductCodeKind = 'sku' | 'barcode';

/**
 * SKU o código de barras de un producto o de una variante. Ambos tipos
 * comparten el espacio de nombres del negocio (PRO-R7).
 */
@Entity({ name: 'product_codes' })
@Unique('UQ_product_codes_business_code', ['business_id', 'code'])
@Index('UQ_product_codes_product_kind', ['product_id', 'kind'], {
  unique: true,
  where: 'variant_id IS NULL',
})
@Index('UQ_product_codes_variant_kind', ['variant_id', 'kind'], {
  unique: true,
  where: 'variant_id IS NOT NULL',
})
@Check('CHK_product_codes_kind', `kind IN ('sku', 'barcode')`)
@Check(
  'CHK_product_codes_format',
  `(kind = 'sku' AND code ~ '^[A-Z0-9._-]{2,32}$') OR (kind = 'barcode' AND code ~ '^[A-Z0-9./-]{4,32}$')`,
)
export class ProductCode {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  /** Mayúsculas, sin espacios. */
  @Column({ type: 'varchar', length: 32 })
  code: string;

  @Column({ type: 'varchar', length: 10 })
  kind: ProductCodeKind;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_product_codes_product',
  })
  product: Product;

  @Column({ type: 'uuid', nullable: true })
  variant_id: string | null;

  @ManyToOne(() => ProductVariant, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_product_codes_variant',
  })
  variant: ProductVariant | null;
}
