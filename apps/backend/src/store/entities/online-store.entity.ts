import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToOne,
  PrimaryColumn,
  UpdateDateColumn,
} from 'typeorm';
import { Branch } from '../../business/entities/branch.entity';
import { Business } from '../../business/entities/business.entity';

/**
 * Tienda en línea del negocio (1:1). Qué sucursales venden, retiran y
 * despachan está en `branches` (`sells_online`, `pickup_enabled`,
 * `delivery_enabled`) y el horario en `branch_opening_hours`.
 */
@Entity({ name: 'online_stores' })
export class OnlineStore {
  @PrimaryColumn('uuid')
  business_id: string;

  @OneToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_online_stores_business',
  })
  business: Business;

  @Column({ type: 'boolean', default: false })
  is_enabled: boolean;

  @Column({ type: 'varchar', length: 80, nullable: true })
  tagline: string | null;

  @Column({ type: 'uuid', nullable: true })
  banner_file_id: string | null;

  /** E.164 (`+591…`). */
  @Column({ type: 'varchar', length: 15, nullable: true })
  whatsapp: string | null;

  /** Sucursal que despacha los envíos. */
  @Column({ type: 'uuid', nullable: true })
  delivery_branch_id: string | null;

  @ManyToOne(() => Branch, { onDelete: 'SET NULL', nullable: true })
  @JoinColumn({
    name: 'delivery_branch_id',
    foreignKeyConstraintName: 'FK_online_stores_delivery_branch',
  })
  delivery_branch: Branch | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  delivery_note: string | null;

  @Column({ type: 'boolean', default: true })
  accept_outside_hours: boolean;

  @Column({ type: 'boolean', default: false })
  show_out_of_stock: boolean;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
