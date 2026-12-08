import { Global, Module } from '@nestjs/common';
import { TypeOrmModule } from '@nestjs/typeorm';
import { AuditLog } from './audit/audit-log.entity';
import { AuditService } from './audit/audit.service';
import { IdempotencyKey } from './idempotency/idempotency-key.entity';
import { IdempotencyService } from './idempotency/idempotency.service';
import { DocumentSequence } from './sequences/document-sequence.entity';
import { DocumentSequenceService } from './sequences/document-sequence.service';

/** Servicios transversales disponibles en toda la app. */
@Global()
@Module({
  imports: [
    TypeOrmModule.forFeature([DocumentSequence, IdempotencyKey, AuditLog]),
  ],
  providers: [DocumentSequenceService, IdempotencyService, AuditService],
  exports: [DocumentSequenceService, IdempotencyService, AuditService],
})
export class CommonModule {}
