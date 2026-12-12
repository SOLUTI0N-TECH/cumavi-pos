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
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Business } from '../../business/entities/business.entity';
import { Category } from './category.entity';
import { ProductImage } from './product-image.entity';
import { ProductOption } from './product-option.entity';
import { ProductVariant } from './product-variant.entity';

/**
 * Producto del catálogo único del negocio (docs/modulos/productos.md). Todo
 * producto tiene al menos una variante: los simples, una oculta por defecto.
 */
@Entity({ name: 'products' })
@Unique('UQ_products_business_slug', ['business_id', 'slug'])
@Index('IDX_products_business_category', ['business_id', 'category_id'])
@Index('IDX_products_business_created', ['business_id', 'created_at'])
// Índice GIN trigram creado a mano en la migración (operador gin_trgm_ops).
@Index('IDX_products_search_trgm', { synchronize: false })
@Check('CHK_products_base_price', 'base_price > 0')
@Check('CHK_products_default_cost', 'default_cost >= 0')
export class Product extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_products_business',
  })
  business: Business;

  @Column({ type: 'uuid' })
  category_id: string;

  @ManyToOne(() => Category, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'category_id',
    foreignKeyConstraintName: 'FK_products_category',
  })
  category: Category;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 80 })
  slug: string;

  @Column({ type: 'text', default: '' })
  description: string;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  base_price: string;

  /** Costo inicial de las variantes nuevas. */
  @Column({ type: 'numeric', precision: 12, scale: 2, default: 0 })
  default_cost: string;

  @Column({ type: 'boolean', default: false })
  has_variants: boolean;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: true })
  show_online: boolean;

  /** Nombre + labels de variantes, normalizado (`normalizeName`). */
  @Column({ type: 'text', default: '' })
  search_text: string;

  @Column({ type: 'uuid', nullable: true })
  created_by: string | null;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @OneToMany(() => ProductOption, (option) => option.product)
  options: ProductOption[];

  @OneToMany(() => ProductVariant, (variant) => variant.product)
  variants: ProductVariant[];

  @OneToMany(() => ProductImage, (image) => image.product)
  images: ProductImage[];
}
