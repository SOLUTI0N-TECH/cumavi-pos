import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import { afterCommit } from '../common/events/after-commit';
import {
  type CashDifferenceEvent,
  DOMAIN_EVENTS,
} from '../common/events/domain-events';
import { CursorPage, decodeCursor, encodeCursor } from '../common/dtos/cursor';
import {
  conflict,
  forbidden,
  notFound,
  unprocessable,
} from '../common/errors/app-error';
import { fromCents, toCents } from '../common/money/money';
import {
  activeBranch,
  assertBranch,
  can,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { cleanText } from '../common/text/text';
import { CashRegister } from '../business/entities/cash-register.entity';
import { CashSummary, CashSummaryService } from './cash-summary.service';
import { CashSessionDto, toCashSessionDto } from './cash.mappers';
import {
  CloseCashSessionDto,
  ListCashSessionsQuery,
  OpenCashSessionDto,
} from './dtos/cash.dtos';
import { CashSession, CloseSnapshot } from './entities/cash-session.entity';

export interface CashSummaryDto extends Omit<CashSummary, 'expectedAmount'> {
  session: CashSessionDto;
  /** Null sin `cash.view_expected` (cierre ciego). */
  expectedAmount: number | null;
}

/** Sesiones de caja (docs/modulos/caja.md): abrir, resumen, cerrar. */
@Injectable()
export class CashSessionsService {
  constructor(
    @InjectRepository(CashSession)
    private readonly sessions: Repository<CashSession>,
    @InjectRepository(CashRegister)
    private readonly registers: Repository<CashRegister>,
    private readonly summaries: CashSummaryService,
    private readonly audit: AuditService,
    private readonly events: EventEmitter2,
  ) {}

  /**
   * Abre una sesión en una caja de la sucursal activa. Dos aperturas a la vez
   * chocan en `UQ_cash_sessions_register_open` → `cashSessionAlreadyOpen`.
   */
  @Transactional()
  async open(
    ctx: TenantContext,
    dto: OpenCashSessionDto,
  ): Promise<CashSessionDto> {
    const existing = await this.sessions.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
    });
    if (existing) return this.get(ctx, existing.id);

    const register = await this.findRegister(ctx, dto.cashRegisterId);
    if (!register.is_active) {
      throw conflict('cashRegisterInactive', 'Cash register is inactive', {
        cashRegisterId: register.id,
      });
    }
    const opening = toCents(dto.openingAmount);
    if (opening < 0) {
      throw unprocessable(
        'negativeOpeningAmount',
        'Opening amount cannot be negative',
      );
    }
    const open = await this.sessions.findOne({
      where: { cash_register_id: register.id, status: 'open' },
    });
    if (open) {
      throw conflict(
        'cashSessionAlreadyOpen',
        'Cash register is already open',
        {
          cashSessionId: open.id,
        },
      );
    }
    await this.sessions.insert({
      id: dto.id,
      business_id: ctx.businessId,
      branch_id: register.branch_id,
      cash_register_id: register.id,
      opened_by: ctx.userId,
      opening_amount: fromCents(opening),
    });
    return this.get(ctx, dto.id);
  }

  /** Sesión abierta de la caja, o null. */
  async current(
    ctx: TenantContext,
    registerId: string,
  ): Promise<CashSessionDto | null> {
    const register = await this.findRegister(ctx, registerId);
    const session = await this.sessions.findOne({
      where: { cash_register_id: register.id, status: 'open' },
      relations: { cash_register: true, opener: true, closer: true },
    });
    return session ? toCashSessionDto(session) : null;
  }

  async summary(ctx: TenantContext, id: string): Promise<CashSummaryDto> {
    const session = await this.findInBranch(ctx, id);
    const summary = await this.summaries.summary(session);
    return {
      ...summary,
      session: toCashSessionDto(session),
      expectedAmount: can(ctx, 'cash.view_expected')
        ? summary.expectedAmount
        : null,
    };
  }

  /**
   * Cierra con el arqueo y congela el resumen (CAJ-R6). Cualquiera con
   * `cash.close` en la sucursal (CAJ-R7). La respuesta trae el esperado y la
   * diferencia aunque el cierre haya sido ciego.
   */
  @Transactional()
  async close(
    ctx: TenantContext,
    id: string,
    dto: CloseCashSessionDto,
  ): Promise<CashSessionDto> {
    const session = await this.lockOpen(ctx, id, 'update');
    const counted = toCents(dto.countedAmount);
    if (counted < 0) {
      throw unprocessable(
        'negativeCountedCash',
        'Counted cash cannot be negative',
      );
    }
    const summary = await this.summaries.summary(session);
    const expected = toCents(summary.expectedAmount);
    const difference = counted - expected;
    const snapshot: CloseSnapshot = {
      sales: summary.sales,
      refunds: summary.refunds,
      cashIn: summary.cashIn,
      cashOut: summary.cashOut,
    };
    await this.sessions.update(id, {
      status: 'closed',
      closed_by: ctx.userId,
      closed_at: new Date(),
      counted_amount: fromCents(counted),
      expected_amount: fromCents(expected),
      difference: fromCents(difference),
      closing_note: dto.note ? cleanText(dto.note) || null : null,
      close_snapshot: snapshot,
    });
    if (difference !== 0) {
      await this.audit.log({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'cash_session.closed_with_difference',
        entity: 'cash_session',
        entityId: id,
        data: {
          expected: fromCents(expected),
          counted: fromCents(counted),
          difference: fromCents(difference),
        },
      });
      const event: CashDifferenceEvent = {
        businessId: ctx.businessId,
        branchId: session.branch_id,
        sessionId: id,
        registerName: (
          await this.registers.findOneByOrFail({
            id: session.cash_register_id,
          })
        ).name,
        difference: fromCents(difference),
        closedByUserId: ctx.userId,
      };
      afterCommit(() => this.events.emit(DOMAIN_EVENTS.cashDifference, event));
    }
    return this.get(ctx, id);
  }

  /** Historial de la sucursal activa, más nuevas primero. */
  async list(
    ctx: TenantContext,
    query: ListCashSessionsQuery,
  ): Promise<CursorPage<CashSessionDto>> {
    const limit = query.limit ?? 30;
    const qb = this.sessions
      .createQueryBuilder('s')
      .leftJoinAndSelect('s.cash_register', 'cash_register')
      .leftJoinAndSelect('s.opener', 'opener')
      .leftJoinAndSelect('s.closer', 'closer')
      .where('s.business_id = :businessId', { businessId: ctx.businessId })
      .andWhere('s.branch_id = :branchId', { branchId: activeBranch(ctx) })
      .orderBy("date_trunc('milliseconds', s.opened_at)", 'DESC')
      .addOrderBy('s.id', 'DESC')
      .limit(limit + 1);
    if (query.registerId) {
      qb.andWhere('s.cash_register_id = :registerId', {
        registerId: query.registerId,
      });
    }
    if (query.status)
      qb.andWhere('s.status = :status', { status: query.status });
    if (query.from) qb.andWhere('s.opened_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('s.opened_at < :to', { to: query.to });
    const cursor = decodeCursor(query.cursor);
    if (cursor) {
      qb.andWhere(
        "(date_trunc('milliseconds', s.opened_at), s.id) < (:cursorAt::timestamptz, :cursorId::uuid)",
        { cursorAt: cursor.at, cursorId: cursor.id },
      );
    }
    const rows = await qb.getMany();
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toCashSessionDto),
      nextCursor:
        rows.length > limit && last
          ? encodeCursor(last.opened_at, last.id)
          : null,
    };
  }

  /** Detalle: quien la abrió o quien ve todas las sesiones. */
  async get(ctx: TenantContext, id: string): Promise<CashSessionDto> {
    const session = await this.findInBranch(ctx, id);
    if (
      session.opened_by !== ctx.userId &&
      !can(ctx, 'cash.view_all_sessions')
    ) {
      throw forbidden('permissionDenied', 'Permission denied', {
        permission: 'cash.view_all_sessions',
      });
    }
    return toCashSessionDto(session);
  }

  /**
   * Sesión abierta de la sucursal activa, bloqueada: `share` para ventas
   * (varias a la vez; el cierre espera), `update` para cierre, salidas y
   * reembolsos en efectivo (serializa el cálculo del esperado). Con
   * `branch = 'accessible'` basta con que el usuario acceda a la sucursal de
   * la sesión (rutas de negocio, como el pago a un proveedor).
   */
  async lockOpen(
    ctx: TenantContext,
    id: string,
    mode: 'share' | 'update',
    branch: 'active' | 'accessible' = 'active',
  ): Promise<CashSession> {
    const [row]: CashSession[] = await this.sessions.query(
      `SELECT * FROM cash_sessions WHERE id = $1 AND business_id = $2
       FOR ${mode === 'share' ? 'SHARE' : 'UPDATE'}`,
      [id, ctx.businessId],
    );
    if (!row) {
      throw notFound('cashSessionNotFound', 'Cash session not found', {
        cashSessionId: id,
      });
    }
    if (branch === 'active') {
      this.assertActiveBranch(ctx, row.branch_id);
    } else {
      assertBranch(ctx, row.branch_id);
    }
    if (row.status !== 'open') {
      throw conflict('cashSessionNotOpen', 'Cash session is closed', {
        cashSessionId: id,
      });
    }
    return row;
  }

  /** Sesión del negocio en la sucursal activa (cualquier estado). */
  async findInBranch(ctx: TenantContext, id: string): Promise<CashSession> {
    const session = await this.sessions.findOne({
      where: { id, business_id: ctx.businessId },
      relations: { cash_register: true, opener: true, closer: true },
    });
    if (!session) {
      throw notFound('cashSessionNotFound', 'Cash session not found', {
        cashSessionId: id,
      });
    }
    this.assertActiveBranch(ctx, session.branch_id);
    return session;
  }

  private async findRegister(ctx: TenantContext, id: string) {
    const register = await this.registers.findOne({
      where: { id, business_id: ctx.businessId },
    });
    if (!register) {
      throw notFound('cashRegisterNotFound', 'Cash register not found', {
        cashRegisterId: id,
      });
    }
    this.assertActiveBranch(ctx, register.branch_id);
    return register;
  }

  /** La caja se opera desde su sucursal (`x-branch-id`). */
  private assertActiveBranch(ctx: TenantContext, branchId: string) {
    if (activeBranch(ctx) !== branchId) {
      throw forbidden(
        'branchForbidden',
        'Switch to the branch of this cash register',
        { branchId },
      );
    }
  }
}
