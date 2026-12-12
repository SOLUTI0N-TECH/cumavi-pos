import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { StoredFile } from '../../files/entities/stored-file.entity';
import { Product } from './product.entity';

/** Foto de un producto; `position` 0 es la principal. */
@Entity({ name: 'product_images' })
@Index('IDX_product_images_product', ['product_id', 'position'])
export class ProductImage {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  product_id: string;

  @ManyToOne(() => Product, (product) => product.images, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'product_id',
    foreignKeyConstraintName: 'FK_product_images_product',
  })
  product: Product;

  @Column({ type: 'uuid' })
  file_id: string;

  @ManyToOne(() => StoredFile, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'file_id',
    foreignKeyConstraintName: 'FK_product_images_file',
  })
  file: StoredFile;

  @Column({ type: 'smallint' })
  position: number;
}
