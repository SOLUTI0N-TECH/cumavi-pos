import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Product } from './product.entity';
import { ProductOptionValue } from './product-option-value.entity';

/** Opción de un producto (Color, Talla), en orden. */
@Entity({ name: 'product_options' })
@Unique('UQ_product_options_product_position', ['product_id', 'position'])
export class ProductOption {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product, (product) => product.options, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_product_options_product',
  })
  product: Product;

  @Column({ type: 'varchar', length: 40 })
  name: string;

  @Column({ type: 'smallint' })
  position: number;

  @OneToMany(() => ProductOptionValue, (value) => value.option)
  values: ProductOptionValue[];
}
