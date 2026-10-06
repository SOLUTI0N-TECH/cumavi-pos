import {
  Column,
  Entity,
  JoinColumn,
  ManyToOne,
  PrimaryGeneratedColumn,
  Unique,
} from 'typeorm';
import { TimestampedEntity } from '../../common/database/base.entity';
import { User } from './user.entity';

/** Vincula un uid de Firebase (SMS, Google, email) con un usuario. */
@Entity({ name: 'auth_identities' })
@Unique('UQ_auth_identities_provider_subject', ['provider', 'subject'])
export class AuthIdentity extends TimestampedEntity {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @ManyToOne(() => User, (user) => user.identities, { onDelete: 'CASCADE' })
  @JoinColumn({
    name: 'user_id',
    foreignKeyConstraintName: 'FK_auth_identities_user',
  })
  user: User;

  /** `firebase` */
  @Column({ type: 'varchar', length: 20 })
  provider: string;

  /** uid de Firebase */
  @Column({ type: 'varchar', length: 128 })
  subject: string;

  /** phone, google.com, password… */
  @Column({ type: 'text', array: true, default: () => "'{}'" })
  sign_in_methods: string[];

  @Column({ type: 'varchar', length: 20, nullable: true })
  phone: string | null;

  @Column({ type: 'varchar', length: 255, nullable: true })
  email: string | null;

  @Column({ type: 'timestamptz', nullable: true })
  last_used_at: Date | null;
}
