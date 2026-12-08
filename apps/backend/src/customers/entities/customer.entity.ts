import {
  Check,
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Business } from '../../business/entities/business.entity';

export type CustomerSource = 'pos' | 'online_order';

/** Cliente del negocio, compartido por todas las sucursales (clientes.md). */
@Entity({ name: 'customers' })
@Index('UQ_customers_business_phone', ['business_id', 'phone_e164'], {
  unique: true,
  where: 'phone_e164 IS NOT NULL AND deleted_at IS NULL',
})
@Index('IDX_customers_business_name', ['business_id', 'name_normalized'])
@Check('CHK_customers_source', `source IN ('pos', 'online_order')`)
@Check(
  'CHK_customers_doc_type',
  `doc_type IS NULL OR doc_type IN ('ci', 'nit')`,
)
export class Customer extends TimestampedEntity {
  /** Puede venir de la app (reintentos sin duplicar). */
  @PrimaryColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_customers_business',
  })
  business: Business;

  @Column({ type: 'varchar', length: 120 })
  name: string;

  @Column({ type: 'varchar', length: 120 })
  name_normalized: string;

  @Column({ type: 'varchar', length: 15, nullable: true })
  phone_e164: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'varchar', length: 3, nullable: true })
  doc_type: 'ci' | 'nit' | null;

  @Column({ type: 'varchar', length: 20, nullable: true })
  doc_number: string | null;

  /** Razón social para la factura. */
  @Column({ type: 'varchar', length: 120, nullable: true })
  invoice_name: string | null;

  @Column({ type: 'varchar', length: 200, nullable: true })
  address: string | null;

  @Column({ type: 'text', nullable: true })
  note: string | null;

  /** Enlace futuro con la cuenta del consumidor (marketplace). */
  @Column({ type: 'uuid', nullable: true })
  user_id: string | null;

  @Column({ type: 'varchar', length: 15, default: 'pos' })
  source: CustomerSource;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;
}
