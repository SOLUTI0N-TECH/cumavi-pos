import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import type { QueryDeepPartialEntity } from 'typeorm/query-builder/QueryPartialEntity';
import { AuditLog } from './audit-log.entity';

export interface AuditEntry {
  businessId?: string | null;
  userId?: string | null;
  action: string;
  entity: string;
  entityId?: string | null;
  data?: Record<string, unknown>;
  ip?: string | null;
}

@Injectable()
export class AuditService {
  constructor(
    @InjectRepository(AuditLog)
    private readonly logs: Repository<AuditLog>,
  ) {}

  /** Se guarda en la transacción en curso (si la hay). */
  async log(entry: AuditEntry): Promise<void> {
    const row: QueryDeepPartialEntity<AuditLog> = {
      business_id: entry.businessId ?? null,
      user_id: entry.userId ?? null,
      action: entry.action,
      entity: entry.entity,
      entity_id: entry.entityId ?? null,
      data: (entry.data ?? null) as QueryDeepPartialEntity<AuditLog>['data'],
      ip: entry.ip ?? null,
    };
    await this.logs.insert(row);
  }
}
