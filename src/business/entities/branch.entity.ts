import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import type { BoliviaDepartment } from '../business.constants';
import { BranchOpeningHour } from './branch-opening-hour.entity';
import { Business } from './business.entity';
import { CashRegister } from './cash-register.entity';

/** Local de un negocio: tiene stock, cajas, ventas y horario propios. */
@Entity({ name: 'branches' })
@Index('UQ_branches_business_name', ['business_id', 'name_normalized'], {
  unique: true,
  where: 'deleted_at IS NULL',
})
@Index('UQ_branches_business_code', ['business_id', 'code'], {
  unique: true,
  where: 'deleted_at IS NULL',
})
@Index('UQ_branches_business_default', ['business_id'], {
  unique: true,
  where: 'is_default AND deleted_at IS NULL',
})
export class Branch extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, (business) => business.branches, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_branches_business',
  })
  business: Business;

  @Column({ type: 'varchar', length: 60 })
  name: string;

  /** Nombre sin mayúsculas ni tildes, para la unicidad. */
  @Column({ type: 'varchar', length: 60 })
  name_normalized: string;

  /** Código corto (`C1`), usado en la numeración de ventas. */
  @Column({ type: 'varchar', length: 6 })
  code: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  department: BoliviaDepartment | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  city: string | null;

  @Column({ type: 'varchar', length: 80, nullable: true })
  zone: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  address: string | null;

  @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
  lat: string | null;

  @Column({ type: 'numeric', precision: 9, scale: 6, nullable: true })
  lng: string | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  /** E.164 */
  @Column({ type: 'varchar', length: 20, nullable: true })
  whatsapp: string | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'boolean', default: false })
  is_default: boolean;

  @Column({ type: 'boolean', default: false })
  sells_online: boolean;

  @Column({ type: 'boolean', default: false })
  pickup_enabled: boolean;

  @Column({ type: 'boolean', default: false })
  delivery_enabled: boolean;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @OneToMany(() => BranchOpeningHour, (hour) => hour.branch)
  opening_hours: BranchOpeningHour[];

  @OneToMany(() => CashRegister, (register) => register.branch)
  cash_registers: CashRegister[];
}
