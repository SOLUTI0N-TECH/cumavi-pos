import { Controller, Get, Query } from '@nestjs/common';
import { ApiBearerAuth, ApiTags } from '@nestjs/swagger';
import type { CursorPage } from '../common/dtos/cursor';
import {
  BusinessScoped,
  Ctx,
  RequirePermission,
} from '../common/tenancy/tenancy.decorators';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { AuditLogDto, ListAuditLogsQuery } from './audit-logs.dtos';
import { AuditLogsService } from './audit-logs.service';

@ApiTags('audit')
@ApiBearerAuth()
@Controller('audit-logs')
export class AuditLogsController {
  constructor(private readonly logs: AuditLogsService) {}

  /** Actividad del negocio: anulaciones, ajustes, cambios de equipo, accesos. */
  @Get()
  @BusinessScoped()
  @RequirePermission('audit.view')
  list(
    @Ctx() ctx: TenantContext,
    @Query() query: ListAuditLogsQuery,
  ): Promise<CursorPage<AuditLogDto>> {
    return this.logs.list(ctx, query);
  }
}
