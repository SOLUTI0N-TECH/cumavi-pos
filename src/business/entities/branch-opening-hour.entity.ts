import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { Branch } from './branch.entity';

/** Tramo de horario de una sucursal (puede haber varios por día). */
@Entity({ name: 'branch_opening_hours' })
@Unique('UQ_branch_opening_hours_slot', ['branch_id', 'weekday', 'opens'])
@Check('CHK_branch_opening_hours_weekday', 'weekday BETWEEN 1 AND 7')
@Check('CHK_branch_opening_hours_range', 'closes > opens')
export class BranchOpeningHour {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  branch_id: string;

  @ManyToOne(() => Branch, (branch) => branch.opening_hours, {
    onDelete: 'CASCADE',
  })
  @JoinColumn({
    name: 'branch_id',
    foreignKeyConstraintName: 'FK_branch_opening_hours_branch',
  })
  branch: Branch;

  /** ISO: 1 = lunes … 7 = domingo. */
  @Column({ type: 'smallint' })
  weekday: number;

  /** `HH:mm:ss` */
  @Column({ type: 'time' })
  opens: string;

  @Column({ type: 'time' })
  closes: string;
}
