import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryColumn,
} from 'typeorm';

export type IdempotencyStatus = 'in_progress' | 'completed';

/** Respuesta guardada por clave de idempotencia (se purga a las 72 h). */
@Entity({ name: 'idempotency_keys' })
@Index('IDX_idempotency_keys_expires_at', ['expires_at'])
export class IdempotencyKey {
  @PrimaryColumn('uuid')
  user_id: string;

  @PrimaryColumn({ type: 'varchar', length: 255 })
  key: string;

  @Column({ type: 'varchar', length: 10 })
  method: string;

  @Column({ type: 'varchar', length: 500 })
  path: string;

  @Column({ type: 'char', length: 64 })
  request_hash: string;

  @Column({ type: 'varchar', length: 20 })
  status: IdempotencyStatus;

  @Column({ type: 'jsonb', nullable: true })
  response_body: unknown;

  @Column({ type: 'uuid', nullable: true })
  resource_id: string | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @Column({ type: 'timestamptz' })
  expires_at: Date;
}
