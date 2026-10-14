import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Branch } from '../../business/entities/branch.entity';
import { StockTransferLine } from './stock-transfer-line.entity';

export const TRANSFER_STATUSES = [
  'draft',
  'sent',
  'received',
  'cancelled',
] as const;
export type TransferStatus = (typeof TRANSFER_STATUSES)[number];

/**
 * Transferencia entre sucursales en dos pasos (INV-R7): al enviar sale el
 * stock del origen, al recibir entra lo recibido en el destino.
 */
@Entity({ name: 'stock_transfers' })
@Unique('UQ_stock_transfers_business_number', ['business_id', 'number'])
@Check('CHK_stock_transfers_branches', 'from_branch_id <> to_branch_id')
@Check(
  'CHK_stock_transfers_status',
  `status IN ('draft', 'sent', 'received', 'cancelled')`,
)
export class StockTransfer extends TimestampedEntity {
  /** Generado por la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'integer' })
  number: number;

  @Column({ type: 'uuid' })
  from_branch_id: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'from_branch_id',
    foreignKeyConstraintName: 'FK_stock_transfers_from_branch',
  })
  from_branch: Branch;

  @Column({ type: 'uuid' })
  to_branch_id: string;

  @ManyToOne(() => Branch, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'to_branch_id',
    foreignKeyConstraintName: 'FK_stock_transfers_to_branch',
  })
  to_branch: Branch;

  @Column({ type: 'varchar', length: 12, default: 'draft' })
  status: TransferStatus;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'uuid' })
  created_by: string;

  @Column({ type: 'timestamptz', nullable: true })
  sent_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  sent_by: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  received_at: Date | null;

  @Column({ type: 'uuid', nullable: true })
  received_by: string | null;

  @OneToMany(() => StockTransferLine, (line) => line.transfer)
  lines: StockTransferLine[];
}
