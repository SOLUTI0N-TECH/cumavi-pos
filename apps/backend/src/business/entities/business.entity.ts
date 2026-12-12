import {
  Check,
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { User } from '../../users/entities/user.entity';
import type {
  BoliviaDepartment,
  BusinessStatus,
  BusinessType,
} from '../business.constants';
import { Branch } from './branch.entity';

/** El cliente del SaaS (tenant). Todo dato de gestión cuelga de un negocio. */
@Entity({ name: 'businesses' })
@Unique('UQ_businesses_slug', ['slug'])
@Check('CHK_businesses_slug', `slug ~ '^[a-z0-9](-?[a-z0-9]){2,39}$'`)
@Check('CHK_businesses_nit', `nit IS NULL OR nit ~ '^[0-9]{5,15}$'`)
@Check('CHK_businesses_status', `status IN ('active', 'suspended', 'closed')`)
export class Business extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 40 })
  slug: string;

  @Column({ type: 'varchar', length: 80 })
  name: string;

  @Column({ type: 'varchar', length: 30 })
  type: BusinessType;

  @Column({ type: 'varchar', length: 20 })
  department: BoliviaDepartment;

  @Column({ type: 'varchar', length: 80, nullable: true })
  city: string | null;

  @Column({ type: 'uuid', nullable: true })
  logo_file_id: string | null;

  @Column({ type: 'varchar', length: 15, nullable: true })
  nit: string | null;

  @Column({ type: 'uuid' })
  owner_user_id: string;

  @ManyToOne(() => User, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'owner_user_id',
    foreignKeyConstraintName: 'FK_businesses_owner',
  })
  owner: User;

  @Column({ type: 'varchar', length: 15, default: 'active' })
  status: BusinessStatus;

  @Column({ type: 'text', nullable: true })
  suspended_reason: string | null;

  @Column({ type: 'varchar', length: 40, default: 'America/La_Paz' })
  timezone: string;

  @Column({ type: 'char', length: 3, default: 'BOB' })
  currency: string;

  @OneToMany(() => Branch, (branch) => branch.business)
  branches: Branch[];
}
