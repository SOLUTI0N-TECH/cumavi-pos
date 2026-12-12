import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
} from 'typeorm';
import { CashSession } from '../../cash/entities/cash-session.entity';
import type { PaymentMethodType } from '../../payments/payment-method.constants';
import { SaleReturnLine } from './sale-return-line.entity';
import { Sale } from './sale.entity';

/** Devolución parcial o total de una venta (VEN-R9), con su reembolso. */
@Entity({ name: 'sale_returns' })
@Index('UQ_sale_returns_branch_number', ['branch_id', 'number'], {
  unique: true,
})
@Index('IDX_sale_returns_sale', ['sale_id'])
@Index('IDX_sale_returns_cash_session', ['cash_session_id'])
@Check('CHK_sale_returns_amount', 'amount >= 0')
export class SaleReturn {
  /** Generado por la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @Column({ type: 'uuid' })
  sale_id: string;

  @ManyToOne(() => Sale, (sale) => sale.returns, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'sale_id',
    foreignKeyConstraintName: 'FK_sale_returns_sale',
  })
  sale: Sale;

  @Column({ type: 'integer' })
  number: number;

  /** Sesión donde se devolvió el dinero (no la de la venta). */
  @Column({ type: 'uuid' })
  cash_session_id: string;

  @ManyToOne(() => CashSession, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'cash_session_id',
    foreignKeyConstraintName: 'FK_sale_returns_cash_session',
  })
  cash_session: CashSession;

  @Column({ type: 'uuid' })
  refund_payment_method_id: string;

  @Column({ type: 'varchar', length: 15 })
  refund_method_type: PaymentMethodType;

  @Column({ type: 'varchar', length: 40 })
  refund_method_name: string;

  @Column({ type: 'boolean' })
  refund_is_cash: boolean;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'text' })
  reason: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 120 })
  user_name: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @OneToMany(() => SaleReturnLine, (line) => line.sale_return)
  lines: SaleReturnLine[];
}
