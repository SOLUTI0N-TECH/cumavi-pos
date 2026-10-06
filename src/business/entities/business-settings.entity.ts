import {
  Check,
  Column,
  Entity,
  JoinColumn,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import type { CostUpdateMode } from '../business.constants';
import { Business } from './business.entity';

/** Ajustes de operación del negocio (1:1). */
@Entity({ name: 'business_settings' })
@Check(
  'CHK_business_settings_cost_mode',
  `cost_update_mode IN ('last', 'average', 'manual')`,
)
@Check(
  'CHK_business_settings_ranges',
  'return_window_days BETWEEN 0 AND 365 AND low_stock_threshold >= 0',
)
export class BusinessSettings {
  @PrimaryColumn('uuid')
  business_id: string;

  @OneToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_business_settings_business',
  })
  business: Business;

  @Column({ type: 'varchar', length: 10, default: 'last' })
  cost_update_mode: CostUpdateMode;

  @Column({ type: 'integer', default: 30 })
  return_window_days: number;

  @Column({ type: 'integer', default: 5 })
  low_stock_threshold: number;

  @Column({ type: 'boolean', default: false })
  allow_sale_without_session: boolean;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
