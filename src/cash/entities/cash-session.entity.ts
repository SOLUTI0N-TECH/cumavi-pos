import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Branch } from '../../business/entities/branch.entity';
import { CashRegister } from '../../business/entities/cash-register.entity';
import { User } from '../../users/entities/user.entity';

export type CashSessionStatus = 'open' | 'closed';

/** Totales congelados al cerrar (CAJ-R6), en Bs. */
export interface CloseSnapshot {
  sales: {
    count: number;
    byMethod: Array<{
      methodId: string;
      name: string;
      type: string;
      isCash: boolean;
      amount: number;
    }>;
  };
  refunds: {
    count: number;
    byMethod: Array<{
      methodId: string;
      name: string;
      type: string;
      isCash: boolean;
      amount: number;
    }>;
  };
  cashIn: number;
  cashOut: number;
}

/**
 * Sesión de una caja: se abre con un monto y se cierra con el arqueo (sin
 * turnos). Como máximo una abierta por caja (CAJ-R1, índice parcial).
 */
@Entity({ name: 'cash_sessions' })
@Index('UQ_cash_sessions_register_open', ['cash_register_id'], {
  unique: true,
  where: `status = 'open'`,
})
@Index('IDX_cash_sessions_branch_opened', ['branch_id', 'opened_at'])
@Check('CHK_cash_sessions_status', `status IN ('open', 'closed')`)
@Check(
  'CHK_cash_sessions_amounts',
  'opening_amount >= 0 AND (counted_amount IS NULL OR counted_amount >= 0)',
)
export class CashSession extends TimestampedEntity {
  /** Generado por la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_cash_sessions_branch',
  })
  branch: Branch;

  @Column({ type: 'uuid' })
  cash_register_id: string;

  @ManyToOne(() => CashRegister, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'cash_register_id',
    foreignKeyConstraintName: 'FK_cash_sessions_register',
  })
  cash_register: CashRegister;

  @Column({ type: 'varchar', length: 10, default: 'open' })
  status: CashSessionStatus;

  @Column({ type: 'uuid' })
  opened_by: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'opened_by',
    foreignKeyConstraintName: 'FK_cash_sessions_opened_by',
  })
  opener: User;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  opened_at: Date;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  opening_amount: string;

  @Column({ type: 'uuid', nullable: true })
  closed_by: string | null;

  @ManyToOne(() => User, { onDelete: 'RESTRICT', nullable: true })
  @JoinColumn({
    name: 'closed_by',
    foreignKeyConstraintName: 'FK_cash_sessions_closed_by',
  })
  closer: User | null;

  @Column({ type: 'timestamptz', nullable: true })
  closed_at: Date | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  counted_amount: string | null;

  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  expected_amount: string | null;

  /** contado − esperado (negativo = falta dinero). */
  @Column({ type: 'numeric', precision: 12, scale: 2, nullable: true })
  difference: string | null;

  @Column({ type: 'text', nullable: true })
  closing_note: string | null;

  @Column({ type: 'jsonb', nullable: true })
  close_snapshot: CloseSnapshot | null;
}
