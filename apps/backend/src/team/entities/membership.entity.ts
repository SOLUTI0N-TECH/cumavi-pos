import {
  Check,
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { Business } from '../../business/entities/business.entity';
import { User } from '../../users/entities/user.entity';
import { MembershipBranch } from './membership-branch.entity';
import { Role } from './role.entity';

export type MembershipStatus = 'active' | 'suspended' | 'removed';

/** Usuario × negocio: rol, sucursales permitidas y si es el dueño. */
@Entity({ name: 'memberships' })
@Unique('UQ_memberships_business_user', ['business_id', 'user_id'])
@Index('UQ_memberships_business_owner', ['business_id'], {
  unique: true,
  where: 'is_owner',
})
@Index('IDX_memberships_user', ['user_id'])
@Check('CHK_memberships_status', `status IN ('active', 'suspended', 'removed')`)
export class Membership extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @ManyToOne(() => Business, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'business_id',
    foreignKeyConstraintName: 'FK_memberships_business',
  })
  business: Business;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_memberships_user',
  })
  user: User;

  @Column({ type: 'uuid' })
  role_id: string;

  @ManyToOne(() => Role, { onDelete: 'RESTRICT' })
  @JoinColumn({
    name: 'role_id',
    foreignKeyConstraintName: 'FK_memberships_role',
  })
  role: Role;

  /** Todos los permisos y sucursales; no se puede quitar. */
  @Column({ type: 'boolean', default: false })
  is_owner: boolean;

  /** Acceso a todas las sucursales (incluidas las futuras). */
  @Column({ type: 'boolean', default: false })
  all_branches: boolean;

  @Column({ type: 'varchar', length: 10, default: 'active' })
  status: MembershipStatus;

  /** PIN de cambio rápido de usuario (scrypt, USR-R6). Nunca sale en la API. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  pin_hash: string | null;

  /** Fallos seguidos del PIN; al llegar a 5 se bloquea 15 minutos. */
  @Column({ type: 'integer', default: 0 })
  pin_failed_attempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  pin_locked_until: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  pin_updated_at: Date | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  joined_at: Date;

  @Column({ type: 'uuid', nullable: true })
  invited_by: string | null;

  @OneToMany(() => MembershipBranch, (mb) => mb.membership)
  branches: MembershipBranch[];
}
