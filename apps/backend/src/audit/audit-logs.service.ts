import { Injectable } from '@nestjs/common';
import { InjectDataSource } from '@nestjs/typeorm';
import { DataSource } from 'typeorm';
import { escapeLike } from '../catalog/products/product-rules';
import { CursorPage, decodeCursor, encodeCursor } from '../common/dtos/cursor';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { AuditLogDto, ListAuditLogsQuery } from './audit-logs.dtos';

interface AuditRow {
  id: string;
  action: string;
  entity: string;
  entity_id: string | null;
  data: Record<string, unknown> | null;
  created_at: Date;
  user_id: string | null;
  user_name: string | null;
}

/** Lectura del registro de auditoría del negocio, más nuevo primero. */
@Injectable()
export class AuditLogsService {
  constructor(@InjectDataSource() private readonly db: DataSource) {}

  async list(
    ctx: TenantContext,
    query: ListAuditLogsQuery,
  ): Promise<CursorPage<AuditLogDto>> {
    const limit = query.limit ?? 30;
    const params: unknown[] = [ctx.businessId];
    const where = ['a.business_id = $1'];
    const param = (value: unknown) => {
      params.push(value);
      return `$${params.length}`;
    };

    if (query.action?.length) {
      const patterns = query.action.map((action) =>
        action.endsWith('.*')
          ? `${escapeLike(action.slice(0, -1))}%`
          : escapeLike(action),
      );
      where.push(`a.action LIKE ANY(${param(patterns)}::text[])`);
    }
    if (query.userId) where.push(`a.user_id = ${param(query.userId)}`);
    if (query.from) where.push(`a.created_at >= ${param(query.from)}`);
    if (query.to) where.push(`a.created_at < ${param(query.to)}`);
    const cursor = decodeCursor(query.cursor);
    if (cursor) {
      where.push(
        `(date_trunc('milliseconds', a.created_at), a.id) < ` +
          `(${param(cursor.at)}::timestamptz, ${param(cursor.id)}::uuid)`,
      );
    }

    const rows: AuditRow[] = await this.db.query(
      `SELECT a.id, a.action, a.entity, a.entity_id, a.data, a.created_at,
              a.user_id, u.display_name AS user_name
         FROM audit_logs a
         LEFT JOIN users u ON u.id = a.user_id
        WHERE ${where.join(' AND ')}
        ORDER BY date_trunc('milliseconds', a.created_at) DESC, a.id DESC
        LIMIT ${param(limit + 1)}`,
      params,
    );
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toAuditLogDto),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(new Date(last.created_at), last.id)
          : null,
    };
  }
}

function toAuditLogDto(row: AuditRow): AuditLogDto {
  return {
    id: row.id,
    action: row.action,
    entity: row.entity,
    entityId: row.entity_id,
    data: row.data,
    user:
      row.user_id && row.user_name
        ? { id: row.user_id, name: row.user_name }
        : null,
    createdAt: new Date(row.created_at).toISOString(),
  };
}
