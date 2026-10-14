import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import {
  conflict,
  forbidden,
  notFound,
  unprocessable,
} from '../common/errors/app-error';
import {
  DocumentSequenceService,
  formatDocumentNumber,
} from '../common/sequences/document-sequence.service';
import {
  activeBranch,
  assertBranch,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { cleanText } from '../common/text/text';
import { afterCommit } from '../common/events/after-commit';
import {
  DOMAIN_EVENTS,
  type TransferSentEvent,
} from '../common/events/domain-events';
import { BranchesService } from '../business/branches.service';
import { ProductsService } from '../catalog/products/products.service';
import {
  CreateTransferDto,
  ListTransfersQuery,
  ReceiveTransferDto,
} from './dtos/inventory.dtos';
import { StockTransferLine } from './entities/stock-transfer-line.entity';
import {
  StockTransfer,
  TransferStatus,
} from './entities/stock-transfer.entity';
import { StockService } from './stock.service';

export interface TransferDto {
  id: string;
  number: number;
  displayNumber: string;
  status: TransferStatus;
  fromBranch: { id: string; name: string };
  toBranch: { id: string; name: string };
  note: string | null;
  lines: Array<{
    productId: string;
    variantId: string;
    productName: string;
    variantLabel: string | null;
    quantitySent: number;
    quantityReceived: number | null;
    /** Faltante en tránsito (enviado − recibido) al recibir. */
    shortage: number;
  }>;
  createdAt: string;
  sentAt: string | null;
  receivedAt: string | null;
}

/**
 * Transferencias entre sucursales (INV-R7, INV-R8): borrador → enviada (sale
 * del origen) → recibida (entra lo recibido al destino), o cancelada si
 * todavía es borrador.
 */
@Injectable()
export class TransfersService {
  constructor(
    @InjectRepository(StockTransfer)
    private readonly transfers: Repository<StockTransfer>,
    @InjectRepository(StockTransferLine)
    private readonly lines: Repository<StockTransferLine>,
    private readonly stock: StockService,
    private readonly products: ProductsService,
    private readonly branches: BranchesService,
    private readonly sequences: DocumentSequenceService,
    private readonly events: EventEmitter2,
  ) {}

  /** Borrador desde la sucursal activa. Reintentar con el mismo id no duplica. */
  @Transactional()
  async create(
    ctx: TenantContext,
    dto: CreateTransferDto,
  ): Promise<TransferDto> {
    const fromBranchId = activeBranch(ctx);
    const existing = await this.transfers.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
    });
    if (existing) return this.get(ctx, existing.id);

    if (dto.toBranchId === fromBranchId) {
      throw unprocessable(
        'transferSameBranch',
        'Origin and destination must differ',
      );
    }
    const destination = await this.branches.findOwned(ctx, dto.toBranchId);
    if (!destination.is_active) {
      throw notFound('branchNotFound', 'Destination branch is not active');
    }
    if (!dto.lines.length) {
      throw unprocessable('validationFailed', 'Add at least one line');
    }

    const lines: Array<Partial<StockTransferLine>> = [];
    for (const input of dto.lines) {
      if (!Number.isInteger(input.quantity) || input.quantity <= 0) {
        throw unprocessable(
          'invalidStockQuantity',
          'Quantity must be a whole number above 0',
        );
      }
      const variant = await this.products.resolveVariant(
        ctx,
        input.productId,
        input.variantId,
      );
      if (lines.some((l) => l.variant_id === variant.id)) {
        throw unprocessable('validationFailed', 'Variant sent twice', {
          variantId: variant.id,
        });
      }
      const product = await this.products.findOwned(ctx, input.productId);
      lines.push({
        transfer_id: dto.id,
        variant_id: variant.id,
        product_id: product.id,
        product_name: product.name,
        variant_label: variant.label || null,
        quantity_sent: input.quantity,
      });
    }

    const number = await this.sequences.next(
      ctx.businessId,
      'transfer',
      ctx.businessId,
    );
    await this.transfers.insert({
      id: dto.id,
      business_id: ctx.businessId,
      number,
      from_branch_id: fromBranchId,
      to_branch_id: dto.toBranchId,
      note: dto.note ? cleanText(dto.note) : null,
      created_by: ctx.userId,
    });
    await this.lines.insert(lines);
    return this.get(ctx, dto.id);
  }

  /** Saca el stock del origen (`transferOut`). Solo desde el origen. */
  @Transactional()
  async send(ctx: TenantContext, id: string): Promise<TransferDto> {
    const transfer = await this.lockOwned(ctx, id);
    this.assertAt(ctx, transfer.from_branch_id);
    this.assertStatus(transfer, 'draft');
    const lines = await this.lines.find({ where: { transfer_id: id } });
    await this.stock.apply({
      businessId: ctx.businessId,
      branchId: transfer.from_branch_id,
      userId: ctx.userId,
      sourceType: 'transfer',
      sourceId: id,
      lines: lines.map((line) => ({
        variantId: line.variant_id,
        delta: -line.quantity_sent,
        type: 'transfer_out',
        note: this.noteFor(transfer),
      })),
    });
    await this.transfers.update(id, {
      status: 'sent',
      sent_at: new Date(),
      sent_by: ctx.userId,
    });
    const dto = await this.get(ctx, id);
    const event: TransferSentEvent = {
      businessId: ctx.businessId,
      toBranchId: transfer.to_branch_id,
      transferId: id,
      displayNumber: dto.displayNumber,
      fromBranchName: dto.fromBranch.name,
      sentByUserId: ctx.userId,
    };
    afterCommit(() => this.events.emit(DOMAIN_EVENTS.transferSent, event));
    return dto;
  }

  /**
   * Ingresa en el destino lo recibido (`transferIn`). Las líneas no enviadas
   * se reciben completas; lo que falte queda como faltante en la línea.
   */
  @Transactional()
  async receive(
    ctx: TenantContext,
    id: string,
    dto: ReceiveTransferDto,
  ): Promise<TransferDto> {
    const transfer = await this.lockOwned(ctx, id);
    this.assertAt(ctx, transfer.to_branch_id);
    this.assertStatus(transfer, 'sent');
    const lines = await this.lines.find({ where: { transfer_id: id } });
    const received = new Map(
      (dto.lines ?? []).map((l) => [l.variantId, l.quantityReceived]),
    );
    const unknown = [...received.keys()].find(
      (variantId) => !lines.some((l) => l.variant_id === variantId),
    );
    if (unknown) {
      throw notFound('variantNotFound', 'Variant is not in the transfer', {
        variantId: unknown,
      });
    }

    for (const line of lines) {
      const quantity = received.get(line.variant_id) ?? line.quantity_sent;
      if (
        !Number.isInteger(quantity) ||
        quantity < 0 ||
        quantity > line.quantity_sent
      ) {
        throw unprocessable(
          'invalidStockQuantity',
          'Received quantity must be between 0 and the quantity sent',
          { variantId: line.variant_id },
        );
      }
      line.quantity_received = quantity;
      await this.lines.update(line.id, { quantity_received: quantity });
    }

    await this.stock.apply({
      businessId: ctx.businessId,
      branchId: transfer.to_branch_id,
      userId: ctx.userId,
      sourceType: 'transfer',
      sourceId: id,
      lines: lines
        .filter((line) => line.quantity_received! > 0)
        .map((line) => ({
          variantId: line.variant_id,
          delta: line.quantity_received!,
          type: 'transfer_in',
          note: this.noteFor(transfer),
        })),
    });
    await this.transfers.update(id, {
      status: 'received',
      received_at: new Date(),
      received_by: ctx.userId,
    });
    return this.get(ctx, id);
  }

  /** Solo borradores (INV-R8). */
  @Transactional()
  async cancel(ctx: TenantContext, id: string): Promise<TransferDto> {
    const transfer = await this.lockOwned(ctx, id);
    this.assertAt(ctx, transfer.from_branch_id);
    this.assertStatus(transfer, 'draft');
    await this.transfers.update(id, { status: 'cancelled' });
    return this.get(ctx, id);
  }

  /** De la sucursal activa: `out` (enviadas), `in` (por recibir) o ambas. */
  async list(
    ctx: TenantContext,
    query: ListTransfersQuery,
  ): Promise<TransferDto[]> {
    const branchId = activeBranch(ctx);
    const qb = this.transfers
      .createQueryBuilder('t')
      .select('t.id')
      .where('t.business_id = :businessId', { businessId: ctx.businessId })
      .orderBy('t.created_at', 'DESC')
      .limit(100);
    if (query.direction === 'out') {
      qb.andWhere('t.from_branch_id = :branchId', { branchId });
    } else if (query.direction === 'in') {
      qb.andWhere('t.to_branch_id = :branchId', { branchId });
    } else {
      qb.andWhere(
        '(t.from_branch_id = :branchId OR t.to_branch_id = :branchId)',
        { branchId },
      );
    }
    if (query.status)
      qb.andWhere('t.status = :status', { status: query.status });
    const rows = await qb.getMany();
    return Promise.all(rows.map((row) => this.get(ctx, row.id)));
  }

  async get(ctx: TenantContext, id: string): Promise<TransferDto> {
    const transfer = await this.transfers.findOne({
      where: { id, business_id: ctx.businessId },
      relations: { from_branch: true, to_branch: true, lines: true },
    });
    if (!transfer) {
      throw notFound('transferNotFound', 'Transfer not found', {
        transferId: id,
      });
    }
    // Solo quien trabaja en el origen o en el destino.
    if (
      ctx.branchIds !== 'all' &&
      !ctx.branchIds.has(transfer.from_branch_id) &&
      !ctx.branchIds.has(transfer.to_branch_id)
    ) {
      throw notFound('transferNotFound', 'Transfer not found', {
        transferId: id,
      });
    }
    return this.toDto(transfer);
  }

  private async lockOwned(ctx: TenantContext, id: string) {
    const [row]: StockTransfer[] = await this.transfers.query(
      `SELECT * FROM stock_transfers WHERE id = $1 AND business_id = $2 FOR UPDATE`,
      [id, ctx.businessId],
    );
    if (!row) {
      throw notFound('transferNotFound', 'Transfer not found', {
        transferId: id,
      });
    }
    return row;
  }

  /** La acción se hace desde la sucursal que corresponde (origen o destino). */
  private assertAt(ctx: TenantContext, branchId: string) {
    assertBranch(ctx, branchId);
    if (activeBranch(ctx) !== branchId) {
      throw forbidden(
        'branchForbidden',
        'Switch to the right branch to do this',
        { branchId },
      );
    }
  }

  private assertStatus(transfer: StockTransfer, expected: TransferStatus) {
    if (transfer.status !== expected) {
      throw conflict('invalidTransferTransition', 'Invalid transfer status', {
        status: transfer.status,
      });
    }
  }

  private noteFor(transfer: StockTransfer) {
    return `Transferencia ${formatDocumentNumber('transfer', transfer.number)}`;
  }

  private toDto(transfer: StockTransfer): TransferDto {
    return {
      id: transfer.id,
      number: transfer.number,
      displayNumber: formatDocumentNumber('transfer', transfer.number),
      status: transfer.status,
      fromBranch: {
        id: transfer.from_branch.id,
        name: transfer.from_branch.name,
      },
      toBranch: { id: transfer.to_branch.id, name: transfer.to_branch.name },
      note: transfer.note,
      lines: transfer.lines
        .sort((a, b) => a.product_name.localeCompare(b.product_name))
        .map((line) => ({
          productId: line.product_id,
          variantId: line.variant_id,
          productName: line.product_name,
          variantLabel: line.variant_label,
          quantitySent: line.quantity_sent,
          quantityReceived: line.quantity_received,
          shortage:
            line.quantity_received === null
              ? 0
              : line.quantity_sent - line.quantity_received,
        })),
      createdAt: transfer.created_at.toISOString(),
      sentAt: transfer.sent_at?.toISOString() ?? null,
      receivedAt: transfer.received_at?.toISOString() ?? null,
    };
  }
}
