import { Module } from '@nestjs/common';
import { AuditLogsController } from './audit-logs.controller';
import { AuditLogsService } from './audit-logs.service';

/** Lectura de `audit_logs` (la escritura es `AuditService`, en common). */
@Module({
  controllers: [AuditLogsController],
  providers: [AuditLogsService],
})
export class AuditModule {}
