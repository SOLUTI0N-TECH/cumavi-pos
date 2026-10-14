import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Branch } from './branch.entity';
import { Business } from './business.entity';

/** Punto de cobro de una sucursal ("Caja 1"); sus sesiones están en `cash/`. */
@Entity({ name: 'cash_registers' })
@Index('UQ_cash_registers_branch_name', ['branch_id', 'name_normalized'], {
  unique: true,
  where: 'deleted_at IS NULL',
})
export class CashRegister extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_cash_registers_business',
  })
  business: Business;

  @Column({ type: 'uuid' })
  branch_id: string;

  @ManyToOne(() => Branch, (branch) => branch.cash_registers, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_cash_registers_branch',
  })
  branch: Branch;

  @Column({ type: 'varchar', length: 40 })
  name: string;

  @Column({ type: 'varchar', length: 40 })
  name_normalized: string;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;
}
