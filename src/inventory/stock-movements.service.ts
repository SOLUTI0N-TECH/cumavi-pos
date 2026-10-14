import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { Transactional } from 'typeorm-transactional';
import { AuditService } from '../common/audit/audit.service';
import { unprocessable } from '../common/errors/app-error';
import { fromCents, toCents } from '../common/money/money';
import {
  activeBranch,
  assertPermission,
  type TenantContext,
} from '../common/tenancy/tenant-context';
import { cleanText } from '../common/text/text';
import { ProductsService } from '../catalog/products/products.service';
import {
  CreateStockMovementsDto,
  ListStockMovementsQuery,
  StockMovementLineDto,
} from './dtos/inventory.dtos';
import { StockBatch } from './entities/stock-batch.entity';
import { StockMovement } from './entities/stock-movement.entity';
import {
  StockMovementDto,
  toDbMovementType,
  toStockMovementDto,
} from './stock.mappers';
import { StockLine, StockService } from './stock.service';

interface ResolvedLine {
  input: StockMovementLineDto;
  variantId: string;
}

/**
 * Ingresos de mercadería y ajustes (contrato de F3) e historial de
 * movimientos de la sucursal activa (docs/modulos/inventario.md).
 */
@Injectable()
export class StockMovementsService {
  constructor(
    @InjectRepository(StockBatch)
    private readonly batches: Repository<StockBatch>,
    @InjectRepository(StockMovement)
    private readonly movements: Repository<StockMovement>,
    private readonly stock: StockService,
    private readonly products: ProductsService,
    private readonly audit: AuditService,
  ) {}

  /** Aplica todo el lote o nada (INV-R3). Reintentar con el mismo id no duplica. */
  @Transactional()
  async record(
    ctx: TenantContext,
    dto: CreateStockMovementsDto,
  ): Promise<StockMovementDto[]> {
    const branchId = activeBranch(ctx);
    assertPermission(
      ctx,
      dto.kind === 'receipt' ? 'stock.receive' : 'stock.adjust',
    );

    const existing = await this.batches.findOne({
      where: { id: dto.id, business_id: ctx.businessId },
    });
    if (existing) return this.movementsOfBatch(existing.id);

    if (!dto.lines.length) {
      throw unprocessable(
        dto.kind === 'receipt' ? 'emptyGoodsReceipt' : 'validationFailed',
        'Add at least one line',
      );
    }
    const resolved: ResolvedLine[] = [];
    for (const input of dto.lines) {
      const variant = await this.products.resolveVariant(
        ctx,
        input.productId,
        input.variantId,
      );
      resolved.push({ input, variantId: variant.id });
    }

    const lines =
      dto.kind === 'receipt'
        ? this.receiptLines(resolved)
        : await this.adjustmentLines(ctx, branchId, resolved);

    await this.batches.insert({
      id: dto.id,
      business_id: ctx.businessId,
      branch_id: branchId,
      kind: dto.kind,
      supplier_name: dto.supplierName ? cleanText(dto.supplierName) : null,
      note: dto.note ? cleanText(dto.note) : null,
      user_id: ctx.userId,
    });

    if (dto.kind === 'receipt') {
      await this.updateCosts(ctx, lines);
    }

    const movements = await this.stock.apply({
      businessId: ctx.businessId,
      branchId,
      userId: ctx.userId,
      sourceType: 'batch',
      sourceId: dto.id,
      batchId: dto.id,
      lines,
    });

    if (dto.kind === 'adjustment') {
      await this.audit.log({
        businessId: ctx.businessId,
        userId: ctx.userId,
        action: 'stock.adjusted',
        entity: 'stock_batch',
        entityId: dto.id,
        data: {
          branchId,
          lines: movements.map((m) => ({
            variantId: m.variant_id,
            delta: m.delta,
            reason: m.reason,
          })),
        },
      });
    }
    return movements.map(toStockMovementDto);
  }

  /** Historial de la sucursal activa, más nuevos primero, por cursor. */
  async list(
    ctx: TenantContext,
    query: ListStockMovementsQuery,
  ): Promise<{ items: StockMovementDto[]; nextCursor: string | null }> {
    const limit = query.limit ?? 50;
    const qb = this.movements
      .createQueryBuilder('m')
      .where('m.business_id = :businessId', { businessId: ctx.businessId })
      .andWhere('m.branch_id = :branchId', { branchId: activeBranch(ctx) })
      // El cursor lleva milisegundos (JS); Postgres guarda microsegundos.
      .orderBy("date_trunc('milliseconds', m.created_at)", 'DESC')
      .addOrderBy('m.id', 'DESC')
      .limit(limit + 1);
    if (query.productId) {
      qb.andWhere('m.product_id = :productId', { productId: query.productId });
    }
    if (query.variantId) {
      qb.andWhere('m.variant_id = :variantId', { variantId: query.variantId });
    }
    if (query.types?.length) {
      qb.andWhere('m.type IN (:...types)', {
        types: query.types.map(toDbMovementType),
      });
    }
    if (query.from) qb.andWhere('m.created_at >= :from', { from: query.from });
    if (query.to) qb.andWhere('m.created_at < :to', { to: query.to });
    const cursor = this.decodeCursor(query.cursor);
    if (cursor) {
      qb.andWhere(
        "(date_trunc('milliseconds', m.created_at), m.id) < (:cursorAt::timestamptz, :cursorId::uuid)",
        {
          cursorAt: cursor.createdAt,
          cursorId: cursor.id,
        },
      );
    }

    const rows = await qb.getMany();
    const page = rows.slice(0, limit);
    const last = page[page.length - 1];
    return {
      items: page.map(toStockMovementDto),
      nextCursor:
        rows.length > limit && last
          ? Buffer.from(`${last.created_at.toISOString()}|${last.id}`).toString(
              'base64url',
            )
          : null,
    };
  }

  private receiptLines(resolved: ResolvedLine[]): StockLine[] {
    return resolved.map(({ input, variantId }) => {
      if (!Number.isInteger(input.quantity) || input.quantity! <= 0) {
        throw unprocessable(
          'invalidStockQuantity',
          'Quantity must be a whole number above 0',
          { productId: input.productId },
        );
      }
      const unitCostCents =
        input.unitCost === undefined ? null : toCents(input.unitCost);
      if (unitCostCents !== null && unitCostCents < 0) {
        throw unprocessable('negativeCostPrice', 'Cost cannot be negative');
      }
      return {
        variantId,
        delta: input.quantity!,
        type: 'purchase',
        note: input.note ? cleanText(input.note) : null,
        unitCostCents,
      };
    });
  }

  private async adjustmentLines(
    ctx: TenantContext,
    branchId: string,
    resolved: ResolvedLine[],
  ): Promise<StockLine[]> {
    const counted = resolved.filter(
      ({ input }) => input.countedQuantity !== undefined,
    );
    // Los conteos se calculan con la fila bloqueada hasta el final.
    const current = counted.length
      ? await this.stock.lockQuantities(
          ctx.businessId,
          branchId,
          counted.map((r) => r.variantId),
        )
      : new Map<string, number>();

    return resolved.map(({ input, variantId }) => {
      if (!input.reason) {
        throw unprocessable(
          'adjustmentReasonRequired',
          'Adjustments need a reason',
          { productId: input.productId },
        );
      }
      const hasDelta = input.delta !== undefined;
      const hasCount = input.countedQuantity !== undefined;
      if (hasDelta === hasCount) {
        throw unprocessable(
          'invalidStockQuantity',
          'Send either delta or countedQuantity',
          { productId: input.productId },
        );
      }
      if (hasCount && input.countedQuantity! < 0) {
        throw unprocessable(
          'invalidStockQuantity',
          'Counted quantity cannot be negative',
        );
      }
      const delta = hasDelta
        ? input.delta!
        : input.countedQuantity! - (current.get(variantId) ?? 0);
      if (delta === 0) {
        throw unprocessable('noStockChange', 'The stock does not change', {
          productId: input.productId,
        });
      }
      return {
        variantId,
        delta,
        type: 'adjustment',
        reason: input.reason,
        note: input.note ? cleanText(input.note) : null,
      };
    });
  }

  /**
   * Un ingreso con costo actualiza el costo de la variante según
   * `business_settings.cost_update_mode` (INV-R6): `last` (último costo),
   * `average` (promedio ponderado con el stock de todas las sucursales) o
   * `manual` (no cambia).
   */
  private async updateCosts(
    ctx: TenantContext,
    lines: StockLine[],
  ): Promise<void> {
    const withCost = lines.filter((l) => l.unitCostCents != null);
    if (!withCost.length) return;
    const [settings]: Array<{ cost_update_mode: string }> =
      await this.movements.query(
        `SELECT cost_update_mode FROM business_settings WHERE business_id = $1`,
        [ctx.businessId],
      );
    const mode = settings?.cost_update_mode ?? 'last';
    if (mode === 'manual') return;

    for (const line of withCost) {
      let cents = line.unitCostCents!;
      if (mode === 'average') {
        const [row]: Array<{ cost: string; total: string }> =
          await this.movements.query(
            `SELECT v.cost, COALESCE(SUM(bs.quantity), 0) AS total
             FROM product_variants v
             LEFT JOIN branch_stock bs ON bs.variant_id = v.id
             WHERE v.id = $1 GROUP BY v.cost`,
            [line.variantId],
          );
        const total = Number(row?.total ?? 0);
        if (total > 0) {
          cents = Math.round(
            (total * toCents(row.cost) + line.delta * cents) /
              (total + line.delta),
          );
        }
      }
      await this.movements.query(
        `UPDATE product_variants SET cost = $2, updated_at = now() WHERE id = $1`,
        [line.variantId, fromCents(cents)],
      );
    }
  }

  private async movementsOfBatch(batchId: string) {
    const rows = await this.movements.find({
      where: { batch_id: batchId },
      order: { created_at: 'ASC', id: 'ASC' },
    });
    return rows.map(toStockMovementDto);
  }

  private decodeCursor(cursor?: string) {
    if (!cursor) return null;
    const [createdAt, id] = Buffer.from(cursor, 'base64url')
      .toString('utf8')
      .split('|');
    if (!createdAt || !id || Number.isNaN(Date.parse(createdAt))) {
      throw unprocessable('validationFailed', 'Invalid cursor');
    }
    return { createdAt, id };
  }
}
