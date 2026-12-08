import {
  Column,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { User } from './user.entity';

export type DevicePlatform = 'android' | 'ios' | 'web';

/** Instalación de la app de un usuario (token FCM para push). */
@Entity({ name: 'user_devices' })
@Unique('UQ_user_devices_user_installation', ['user_id', 'installation_id'])
@Index('IDX_user_devices_fcm_token', ['fcm_token'])
export class UserDevice extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  // LaCase olvidaba el JoinColumn y TypeORM creaba una columna "userId" extra.
  @ManyToOne(() => User, (user) => user.devices, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_user_devices_user',
  })
  user: User;

  @Column({ type: 'varchar', length: 100 })
  installation_id: string;

  @Column({ type: 'varchar', length: 10 })
  platform: DevicePlatform;

  @Column({ type: 'text', nullable: true })
  fcm_token: string | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  app_version: string | null;

  @Column({ type: 'timestamptz', default: () => 'now()' })
  last_seen_at: Date;

  @Column({ type: 'boolean', default: true })
  is_active: boolean;
}
