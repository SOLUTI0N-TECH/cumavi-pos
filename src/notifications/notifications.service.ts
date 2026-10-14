import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { IsNull, Repository } from 'typeorm';
import { CursorPage, decodeCursor, encodeCursor } from '../common/dtos/cursor';
import { notFound } from '../common/errors/app-error';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { RealtimeService } from '../realtime/realtime.service';
import {
  Notification,
  type NotificationType,
} from './entities/notification.entity';
import { PushService } from './push.service';

export interface NotificationDto {
  id: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, string>;
  branchId: string | null;
  readAt: string | null;
  createdAt: string;
}

export interface NotifyInput {
  businessId: string;
  /** Null: todo el negocio. */
  branchId: string | null;
  /** Reciben los miembros activos con este permiso (y el dueño). */
  permission: string;
  type: NotificationType;
  title: string;
  body: string;
  data: Record<string, string>;
  /** Quien hizo la acción no se avisa a sí mismo. */
  exceptUserId?: string;
}

/** Bandeja dentro de la app + socket + push (archivos-y-notificaciones.md). */
@Injectable()
export class NotificationsService {
  constructor(
    @InjectRepository(Notification)
    private readonly notifications: Repository<Notification>,
    private readonly realtime: RealtimeService,
    private readonly push: PushService,
  ) {}

  async notify(input: NotifyInput): Promise<void> {
    const userIds = (await this.recipients(input)).filter(
      (id) => id !== input.exceptUserId,
    );
    if (!userIds.length) return;
    const rows = await this.notifications.save(
      userIds.map((userId) =>
        this.notifications.create({
          user_id: userId,
          business_id: input.businessId,
          branch_id: input.branchId,
          type: input.type,
          title: input.title,
          body: input.body,
          data: input.data,
        }),
      ),
    );
    for (const row of rows) {
      this.realtime.toUsers(
        [row.user_id],
        'notification.created',
        this.toDto(row),
      );
    }
    await this.push.sendToUsers(userIds, {
      title: input.title,
      body: input.body,
      data: { type: input.type, businessId: input.businessId, ...input.data },
    });
  }

  async list(
    ctx: TenantContext,
    query: { unread?: boolean; cursor?: string; limit?: number },
  ): Promise<CursorPage<NotificationDto> & { unreadCount: number }> {
    const limit = query.limit ?? 30;
    const qb = this.notifications
      .createQueryBuilder('n')
      .where('n.user_id = :userId AND n.business_id = :businessId', {
        userId: ctx.userId,
        businessId: ctx.businessId,
      })
      .orderBy("date_trunc('milliseconds', n.created_at)", 'DESC')
      .addOrderBy('n.id', 'DESC')
      .limit(limit + 1);
    if (query.unread) qb.andWhere('n.read_at IS NULL');
    const cursor = decodeCursor(query.cursor);
    if (cursor) {
      qb.andWhere(
        "(date_trunc('milliseconds', n.created_at), n.id) < (:at::timestamptz, :id::uuid)",
        { at: cursor.at, id: cursor.id },
      );
    }
    const rows = await qb.getMany();
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    const unreadCount = await this.notifications.count({
      where: {
        user_id: ctx.userId,
        business_id: ctx.businessId,
        read_at: IsNull(),
      },
    });
    return {
      items: page.map((row) => this.toDto(row)),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(last.created_at, last.id)
          : null,
      unreadCount,
    };
  }

  async markRead(ctx: TenantContext, id: string): Promise<void> {
    const result = await this.notifications.update(
      { id, user_id: ctx.userId, business_id: ctx.businessId },
      { read_at: () => 'COALESCE(read_at, now())' },
    );
    if (!result.affected) {
      throw notFound('notificationNotFound', 'Notification not found');
    }
  }

  async markAllRead(ctx: TenantContext): Promise<void> {
    await this.notifications.update(
      { user_id: ctx.userId, business_id: ctx.businessId, read_at: IsNull() },
      { read_at: () => 'now()' },
    );
  }

  /** Dueño + miembros activos con el permiso y acceso a la sucursal. */
  private async recipients(input: NotifyInput): Promise<string[]> {
    const rows: Array<{ user_id: string }> = await this.notifications.query(
      `SELECT DISTINCT m.user_id FROM memberships m
       WHERE m.business_id = $1 AND m.status = 'active'
         AND (m.is_owner OR (
           EXISTS (SELECT 1 FROM role_permissions rp
                   WHERE rp.role_id = m.role_id AND rp.permission_key = $2)
           AND ($3::uuid IS NULL OR m.all_branches OR EXISTS (
             SELECT 1 FROM membership_branches mb
             WHERE mb.membership_id = m.id AND mb.branch_id = $3))))`,
      [input.businessId, input.permission, input.branchId],
    );
    return rows.map((row) => row.user_id);
  }

  private toDto(row: Notification): NotificationDto {
    return {
      id: row.id,
      type: row.type,
      title: row.title,
      body: row.body,
      data: row.data,
      branchId: row.branch_id,
      readAt: row.read_at?.toISOString() ?? null,
      createdAt: row.created_at.toISOString(),
    };
  }
}
