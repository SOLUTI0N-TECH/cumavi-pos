import { Column, Entity, JoinColumn, ManyToOne, PrimaryColumn } from 'typeorm';
import { ProductOptionValue } from './product-option-value.entity';
import { ProductOption } from './product-option.entity';
import { ProductVariant } from './product-variant.entity';

/** Valor que toma una variante para cada opción. */
@Entity({ name: 'product_variant_values' })
export class ProductVariantValue {
  @PrimaryColumn('uuid')
  variant_id: string;

  @PrimaryColumn('uuid')
  option_id: string;

  @ManyToOne(() => ProductVariant, (variant) => variant.values, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'variant_id',
    foreignKeyConstraintName: 'FK_product_variant_values_variant',
  })
  variant: ProductVariant;

  @ManyToOne(() => ProductOption, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'option_id',
    foreignKeyConstraintName: 'FK_product_variant_values_option',
  })
  option: ProductOption;

  @Column({ type: 'uuid' })
  option_value_id: string;

  @ManyToOne(() => ProductOptionValue, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'option_value_id',
    foreignKeyConstraintName: 'FK_product_variant_values_value',
  })
  option_value: ProductOptionValue;
}
