import {
  Column,
  DeleteDateColumn,
  Entity,
  OneToMany,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { UserDevice } from './user-device.entity';

/**
 * Cuenta de una persona en Cumavi (consumidor o empleado). Entra con correo y
 * contraseña; la relación con negocios es la membresía.
 */
@Entity({ name: 'users' })
@Unique('UQ_users_email', ['email'])
export class User extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'varchar', length: 120 })
  display_name: string;

  /** Identificador de login. Siempre en minúsculas y sin espacios. */
  @Column({ type: 'varchar', length: 255 })
  email: string;

  /** `scrypt$…` (ver `PasswordService`). Nunca sale en las respuestas. */
  @Column({ type: 'varchar', length: 255, select: false })
  password_hash: string;

  /** Contraseña temporal (reset del dueño o del superadmin): debe cambiarla. */
  @Column({ type: 'boolean', default: false })
  must_change_password: boolean;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  password_changed_at: Date;

  @Column({ type: 'int', default: 0 })
  failed_login_attempts: number;

  @Column({ type: 'timestamptz', nullable: true })
  locked_until: Date | null;

  /** Contacto, no identifica la cuenta. E.164 (`+59176543210`). */
  @Column({ type: 'varchar', length: 20, nullable: true })
  phone_e164: string | null;

  @Column({ type: 'uuid', nullable: true })
  avatar_file_id: string | null;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;

  @Column({ type: 'timestamptz', nullable: true })
  last_login_at: Date | null;

  @DeleteDateColumn({ type: 'timestamptz', nullable: true })
  deleted_at: Date | null;

  @OneToMany(() => UserDevice, (device) => device.user)
  devices: UserDevice[];
}
