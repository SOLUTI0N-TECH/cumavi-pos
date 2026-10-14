import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Business } from '../../business/entities/business.entity';

/**
 * Categoría propia del negocio (docs/modulos/categorias.md). Las iniciales se
 * crean en el registro; el CRUD está en `CategoriesService`.
 */
@Entity({ name: 'categories' })
@Unique('UQ_categories_business_name', ['business_id', 'name_normalized'])
@Check('CHK_categories_name_length', 'char_length(name) BETWEEN 2 AND 30')
export class Category extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_categories_business',
  })
  business: Business;

  @Column({ type: 'varchar', length: 30 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  name_normalized: string;

  @Column({ type: 'integer', default: 0 })
  sort_order: number;

  @Column({ type: 'boolean', default: false })
  is_archived: boolean;
}
