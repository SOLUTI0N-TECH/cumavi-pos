import {
  Check,
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { CashSession } from './cash-session.entity';

export const CASH_MOVEMENT_TYPES = ['in', 'out'] as const;
export type CashMovementType = (typeof CASH_MOVEMENT_TYPES)[number];

export const CASH_MOVEMENT_REASONS = [
  'change_fund',
  'expense',
  'withdrawal',
  'supplier_payment',
  'other',
] as const;
export type CashMovementReason = (typeof CASH_MOVEMENT_REASONS)[number];

const list = (values: readonly string[]) =>
  values.map((v) => `'${v}'`).join(', ');

/**
 * Entrada o salida de efectivo de una sesión (fondo de cambio, gastos,
 * retiros, pago a proveedor). Solo inserción.
 */
@Entity({ name: 'cash_movements' })
@Index('IDX_cash_movements_session', ['session_id'])
@Check('CHK_cash_movements_type', `type IN (${list(CASH_MOVEMENT_TYPES)})`)
@Check(
  'CHK_cash_movements_reason',
  `reason IN (${list(CASH_MOVEMENT_REASONS)})`,
)
@Check('CHK_cash_movements_amount', 'amount > 0')
export class CashMovement {
  /** Generado por la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @Column({ type: 'uuid' })
  session_id: string;

  @ManyToOne(() => CashSession, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'session_id',
    foreignKeyConstraintName: 'FK_cash_movements_session',
  })
  session: CashSession;

  @Column({ type: 'varchar', length: 3 })
  type: CashMovementType;

  @Column({ type: 'numeric', precision: 12, scale: 2 })
  amount: string;

  @Column({ type: 'varchar', length: 20 })
  reason: CashMovementReason;

  @Column({ type: 'text', nullable: true })
  description: string | null;

  @Column({ type: 'uuid', nullable: true })
  photo_file_id: string | null;

  /** Origen automático (ej. pago a proveedor en B9). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  source_type: string | null;

  @Column({ type: 'uuid', nullable: true })
  source_id: string | null;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'varchar', length: 120 })
  user_name: string;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
