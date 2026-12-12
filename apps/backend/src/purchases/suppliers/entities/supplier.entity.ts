import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../../common/database/base.entity';
import { Business } from '../../../business/entities/business.entity';

/**
 * Proveedor del negocio (compras.md, COM-R9): nombre único y, en lugar de
 * borrarse, se desactiva.
 */
@Entity({ name: 'suppliers' })
@Index('UQ_suppliers_business_name', ['business_id', 'name_normalized'], {
  unique: true,
})
export class Supplier extends TimestampedEntity {
  /** Puede venir de la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_suppliers_business',
  })
  business: Business;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 120 })
  name_normalized: string;

  @Column({ type: 'varchar', length: 20, nullable: true })
  nit: string | null;

  @Column({ type: 'varchar', length: 120, nullable: true })
  contact_name: string | null;

  @Column({ type: 'varchar', length: 15, nullable: true })
  phone_e164: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  address: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;
}
