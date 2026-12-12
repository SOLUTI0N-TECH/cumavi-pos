import { CreateDateColumn, UpdateDateColumn } from 'typeorm';

/** Timestamps con zona horaria para todas las tablas. */
export abstract class TimestampedEntity {
  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;

  @UpdateDateColumn({ type: 'timestamptz' })
  updated_at: Date;
}
