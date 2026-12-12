import { randomUUID } from 'crypto';
import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import { conflict, unprocessable } from '../common/errors/app-error';
import { centsToNumber, fromCents, toCents } from '../common/money/money';
import type { TenantContext } from '../common/tenancy/tenant-context';
import { cleanText } from '../common/text/text';
import type { BufferedFile, FileDto } from '../files/files.service';
import { FilesService } from '../files/files.service';
import { CashSessionsService } from './cash-sessions.service';
import { CashSummaryService } from './cash-summary.service';
import {
  CashMovementDto,
  toCashMovementDto,
  toDbCashReason,
} from './cash.mappers';
import { ApiCashMovementReason, CreateCashMovementDto } from './dtos/cash.dtos';
import { CashMovement } from './entities/cash-movement.entity';

/** Motivos válidos para cada tipo de movimiento. */
const REASONS_BY_TYPE: Record<'in' | 'out', ApiCashMovementReason[]> = {
  in: ['changeFund', 'other'],
  out: ['expense', 'withdrawal', 'supplierPayment', 'other'],
};

/** Entradas y salidas de efectivo de una sesión, con foto opcional. */
@Injectable()
export class CashMovementsService {
  constructor(
    @InjectRepository(CashMovement)
    private readonly movements: Repository<CashMovement>,
    private readonly sessions: CashSessionsService,
    private readonly summaries: CashSummaryService,
    private readonly files: FilesService,
    private readonly audit: AuditService,
  ) {}

  /** Foto del comprobante, antes de registrar el movimiento. */
  async uploadPhoto(
    ctx: TenantContext,
    file: BufferedFile | undefined,
  ): Promise<FileDto> {
    const stored = await this.files.uploadImage({
      file,
      ownerUserId: ctx.userId,
      businessId: ctx.businessId,
      purpose: 'cash_photo',
      process: true,
    });
    return this.files.toDto(stored);
  }

  /**
   * Una salida no puede dejar el esperado bajo 0 (CAJ-R5): la sesión se
   * bloquea `FOR UPDATE` para que dos salidas no usen el mismo efectivo.
   */
  @Transactional()
  async create(
    ctx: TenantContext,
    sessionId: string,
    dto: CreateCashMovementDto,
  ): Promise<CashMovementDto> {
    const existing = await this.movements.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
    });
    if (existing) return this.toDto(existing);

    const session = await this.sessions.lockOpen(ctx, sessionId, 'update');
    if (!REASONS_BY_TYPE[dto.type].includes(dto.reason)) {
      throw unprocessable(
        'invalidCashMovementReason',
        `Reason ${dto.reason} is not valid for a cash ${dto.type}`,
      );
    }
    const amount = toCents(dto.amount);
    if (dto.photoFileId) {
      await this.files.findAttachable(dto.photoFileId, {
        userId: ctx.userId,
        businessId: ctx.businessId,
      });
    }
    if (dto.type === 'out') {
      const available = await this.summaries.expectedCents(session);
      if (available - amount < 0) {
        throw conflict('insufficientCash', 'Not enough cash in the register', {
          available: centsToNumber(available),
        });
      }
    }

    const [user]: Array<{ display_name: string }> = await this.movements.query(
      `SELECT display_name FROM users WHERE id = $1`,
      [ctx.userId],
    );
    await this.movements.insert({
      id: dto.id,
      business_id: ctx.businessId,
      branch_id: session.branch_id,
      session_id: session.id,
      type: dto.type,
      amount: fromCents(amount),
      reason: toDbCashReason(dto.reason),
      description: dto.description ? cleanText(dto.description) || null : null,
      photo_file_id: dto.photoFileId ?? null,
      user_id: ctx.userId,
      user_name: user?.display_name ?? 'Usuario',
    });
    if (dto.type === 'out') {
      await this.audit.log({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'cash.withdrawn',
        entity: 'cash_movement',
        entityId: dto.id,
        data: {
          sessionId: session.id,
          amount: fromCents(amount),
          reason: dto.reason,
        },
      });
    }
    const saved = await this.movements.findOneByOrFail({ id: dto.id });
    return this.toDto(saved);
  }

  /**
   * Salida que genera otro módulo (pago a proveedor, CAJ-R9): misma regla
   * de saldo que una salida manual, con su origen en `source_type` /
   * `source_id`. Debe correr dentro de la transacción de quien la llama.
   */
  async recordAutomaticOut(
    ctx: TenantContext,
    input: {
      sessionId: string;
      amountCents: number;
      reason: ApiCashMovementReason;
      description: string;
      sourceType: string;
      sourceId: string;
    },
  ): Promise<CashMovement> {
    const session = await this.sessions.lockOpen(
      ctx,
      input.sessionId,
      'update',
      'accessible',
    );
    const available = await this.summaries.expectedCents(session);
    if (available - input.amountCents < 0) {
      throw conflict('insufficientCash', 'Not enough cash in the register', {
        available: centsToNumber(available),
      });
    }
    const [user]: Array<{ display_name: string }> = await this.movements.query(
      `SELECT display_name FROM users WHERE id = $1`,
      [ctx.userId],
    );
    const id = randomUUID();
    await this.movements.insert({
      id,
      business_id: ctx.businessId,
      branch_id: session.branch_id,
      session_id: session.id,
      type: 'out',
      amount: fromCents(input.amountCents),
      reason: toDbCashReason(input.reason),
      description: cleanText(input.description).slice(0, 300) || null,
      photo_file_id: null,
      source_type: input.sourceType,
      source_id: input.sourceId,
      user_id: ctx.userId,
      user_name: user?.display_name ?? 'Usuario',
    });
    return this.movements.findOneByOrFail({ id });
  }

  async list(
    ctx: TenantContext,
    sessionId: string,
  ): Promise<CashMovementDto[]> {
    const session = await this.sessions.findInBranch(ctx, sessionId);
    const rows = await this.movements.find({
      where: { session_id: session.id },
      order: { created_at: 'ASC', id: 'ASC' },
    });
    const urls = await this.files.urlsByIds(rows.map((m) => m.photo_file_id));
    return rows.map((m) => toCashMovementDto(m, urls));
  }

  private async toDto(movement: CashMovement) {
    return toCashMovementDto(
      movement,
      await this.files.urlsByIds([movement.photo_file_id]),
    );
  }
}
