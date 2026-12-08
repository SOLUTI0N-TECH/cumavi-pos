import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { User } from '../../users/entities/user.entity';
import { UserDevice } from '../../users/entities/user-device.entity';

/**
 * Refresh token rotativo. Solo se guarda su sha256. Cada uso emite uno nuevo
 * de la misma familia (`family_id` = sesión) y marca este como usado; si un
 * token usado vuelve a llegar, se revoca toda la familia.
 */
@Entity({ name: 'refresh_tokens' })
@Unique('UQ_refresh_tokens_hash', ['token_hash'])
@Index('IDX_refresh_tokens_family', ['family_id'])
export class RefreshToken {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_refresh_tokens_user',
  })
  user: User;

  @Column({ type: 'uuid' })
  family_id: string;

  @Column({ type: 'char', length: 64 })
  token_hash: string;

  @Column({ type: 'uuid', nullable: true })
  parent_id: string | null;

  @Column({ type: 'uuid', nullable: true })
  device_id: string | null;

  @ManyToOne(() => UserDevice, { onDelete: 'SET NULL' })
  @JoinColumn({
    name: 'device_id',
    foreignKeyConstraintName: 'FK_refresh_tokens_device',
  })
  device: UserDevice | null;

  @Column({ type: 'timestamptz' })
  expires_at: Date;

  @Column({ type: 'timestamptz', nullable: true })
  used_at: Date | null;

  @Column({ type: 'timestamptz', nullable: true })
  revoked_at: Date | null;

  @Column({ type: 'varchar', length: 30, nullable: true })
  revoked_reason: string | null;

  @Column({ type: 'varchar', length: 64, nullable: true })
  ip: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  user_agent: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
