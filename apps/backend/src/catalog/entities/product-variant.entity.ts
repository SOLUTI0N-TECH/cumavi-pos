import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { ProductImage } from './product-image.entity';
import { Product } from './product.entity';
import { ProductVariantValue } from './product-variant-value.entity';

/**
 * Combinación de valores de opciones (`rojo/40`) o la variante oculta de un
 * producto simple (`default`). Stock, ventas y pedidos apuntan siempre aquí.
 */
@Entity({ name: 'product_variants' })
@Index('UQ_product_variants_product_key', ['product_id', 'key'], {
  unique: true,
  where: 'deleted_at IS NULL',
})
@Index('UQ_product_variants_product_default', ['product_id'], {
  unique: true,
  where: 'is_default AND deleted_at IS NULL',
})
@Index('IDX_product_variants_business', ['business_id'])
@Check('CHK_product_variants_price', 'price IS NULL OR price > 0')
@Check('CHK_product_variants_cost', 'cost >= 0')
export class ProductVariant extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product, (product) => product.variants, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_product_variants_product',
  })
  product: Product;

  /** Valores en minúsculas unidos con `/` (como `ProductVariant.idFor` de la app). */
  @Column({ type: 'varchar', length: 200 })
  key: string;

  /** `Rojo · 40`; vacío en la variante por defecto. */
  @Column({ type: 'varchar', length: 200, default: '' })
  label: string;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  /** Sobrescribe `products.base_price`. */
  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  price: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  cost: string;

  @Column({ type: 'uuid', nullable: true })
  image_id: string | null;

  @ManyToOne(() => ProductImage, { onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'image_id',
    foreignKeyConstraintName: 'FK_product_variants_image',
  })
  image: ProductImage | null;

  @Column({ type: 'integer', default: 0 })
  position: number;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @OneToMany(() => ProductVariantValue, (value) => value.variant)
  values: ProductVariantValue[];
}
