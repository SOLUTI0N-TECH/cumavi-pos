import {
  Column,
  DeleteDateColumn,
  Entity,
  Index,
  OneToMany,
  PrimaryGeneratedColumn,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { AuthIdentity } from './auth-identity.entity';
import { UserDevice } from './user-device.entity';

/**
 * Cuenta de una persona en Cumavi (consumidor o empleado). Sin contraseña:
 * la identidad la verifica Firebase. La relación con negocios es la membresía.
 */
@Entity({ name: 'users' })
@Index('UQ_users_phone', ['phone_e164'], {
  unique: true,
  where: 'phone_e164 IS NOT NULL',
})
@Index('UQ_users_email', ['email'], {
  unique: true,
  where: 'email IS NOT NULL',
})
export class User extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  display_name: string;

  /** E.164 (`+59176543210`). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone_e164: string | null;

  /** Siempre en minúsculas. */
  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'uuid', nullable: true })
  avatar_file_id: string | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  last_login_at: Date | null;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @OneToMany(() => AuthIdentity, (identity) => identity.user)
  identities: AuthIdentity[];

  @OneToMany(() => UserDevice, (device) => device.user)
  devices: UserDevice[];
}
