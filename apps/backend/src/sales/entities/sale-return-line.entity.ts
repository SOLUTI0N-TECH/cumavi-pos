import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { SaleLine } from './sale-line.entity';
import { SaleReturn } from './sale-return.entity';

@Entity({ name: 'sale_return_lines' })
@Index('UQ_sale_return_lines_return_line', ['return_id', 'sale_line_id'], {
  unique: true,
})
@Check('CHK_sale_return_lines_quantity', 'quantity > 0 AND amount >= 0')
export class SaleReturnLine {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  return_id: string;

  @ManyToOne(() => SaleReturn, (ret) => ret.lines, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'return_id',
    foreignKeyConstraintName: 'FK_sale_return_lines_return',
  })
  sale_return: SaleReturn;

  @Column({ type: 'uuid' })
  sale_line_id: string;

  @ManyToOne(() => SaleLine, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'sale_line_id',
    foreignKeyConstraintName: 'FK_sale_return_lines_sale_line',
  })
  sale_line: SaleLine;

  @Column({ type: 'integer' })
  quantity: number;

  /** Monto devuelto, con el descuento ya prorrateado (VEN-R10). */
  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  /** Si las unidades volvieron al stock. */
  @Column({ type: 'boolean' })
  restock: boolean;
}
