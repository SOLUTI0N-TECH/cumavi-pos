import {
  Column,
  CreateDateColumn,
  Entity,
  Index,
  PrimaryGeneratedColumn,
} from 'typeorm';

export const NOTIFICATION_TYPES = [
  'order.created',
  'cash_session.difference',
  'transfer.sent',
  'purchase.received',
  'stock.low',
] as const;
export type NotificationType = (typeof NOTIFICATION_TYPES)[number];

/** Bandeja de notificaciones de un usuario dentro de un negocio. */
@Entity({ name: 'notifications' })
@Index('IDX_notifications_user_read', ['user_id', 'read_at', 'created_at'])
export class Notification {
  @PrimaryGeneratedColumn('uuid')
  id: string;

  @Column({ type: 'uuid' })
  user_id: string;

  @Column({ type: 'uuid' })
  business_id: string;

  @Column({ type: 'uuid', nullable: true })
  branch_id: string | null;

  @Column({ type: 'varchar', length: 40 })
  type: NotificationType;

  @Column({ type: 'varchar', length: 120 })
  title: string;

  @Column({ type: 'varchar', length: 300 })
  body: string;

  /** Para abrir la pantalla correcta (`{orderId}`, `{transferId}`…). */
  @Column({ type: 'jsonb', default: () => `'{}'` })
  data: Record<string, string>;

  @Column({ type: 'timestamptz', nullable: true })
  read_at: Date | null;

  @CreateDateColumn({ type: 'timestamptz' })
  created_at: Date;
}
