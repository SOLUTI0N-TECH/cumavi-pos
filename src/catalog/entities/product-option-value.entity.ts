import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { ProductOption } from './product-option.entity';

/** Valor de una opción (Rojo, 40), en orden. */
@Entity({ name: 'product_option_values' })
@Unique('UQ_product_option_values_option_position', ['option_id', 'position'])
export class ProductOptionValue {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  option_id: string;

  @ManyToOne(() => ProductOption, (option) => option.values, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'option_id',
    foreignKeyConstraintName: 'FK_product_option_values_option',
  })
  option: ProductOption;

  @Column({ type: 'varchar', length: 40 })
  value: string;

  @Column({ type: 'smallint' })
  position: number;
}
