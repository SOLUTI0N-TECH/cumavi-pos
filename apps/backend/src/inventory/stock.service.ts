import { Injectable } from '@nestjs/common';
import { EventEmitter2 } from '@nestjs/event-emitter';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { conflict, notFound } from '../common/errors/app-error';
import { afterCommit } from '../common/events/after-commit';
import {
  DOMAIN_EVENTS,
  type StockLowEvent,
} from '../common/events/domain-events';
import { fromCents } from '../common/money/money';
import { BranchStock } from './entities/branch-stock.entity';
import {
  AdjustmentReason,
  StockMovement,
  StockMovementType,
  StockSourceType,
} from './entities/stock-movement.entity';
import { crossedMinimum } from './stock-rules';

export interface StockLine {
  variantId: string;
  /** Entero distinto de 0. */
  delta: number;
  type: StockMovementType;
  reason?: AdjustmentReason | null;
  note?: string | null;
  /** Costo unitario en centavos (ingresos). */
  unitCostCents?: number | null;
}

export interface ApplyStockInput {
  businessId: string;
  branchId: string;
  userId: string;
  sourceType: StockSourceType;
  sourceId?: string | null;
  batchId?: string | null;
  lines: StockLine[];
}

interface VariantInfo {
  id: string;
  product_id: string;
  product_name: string;
  label: string;
}

export interface MinStockRow {
  variantId: string;
  quantity: number;
  minStock: number | null;
}

/**
 * Única vía de escritura del stock (docs/arquitectura-backend.md §8). Se llama
 * dentro de la transacción del caso de uso: si una línea deja el stock bajo 0,
 * lanza `insufficientStock` y nada del lote queda aplicado.
 */
@Injectable()
export class StockService {
  constructor(
    @InjectRepository(BranchStock)
    private readonly stock: Repository<BranchStock>,
    @InjectRepository(StockMovement)
    private readonly movements: Repository<StockMovement>,
    private readonly events: EventEmitter2,
  ) {}

  async apply(input: ApplyStockInput): Promise<StockMovement[]> {
    if (!input.lines.length) return [];
    const variants = await this.variantInfo(
      input.businessId,
      input.lines.map((line) => line.variantId),
    );
    const userName = await this.userName(input.userId);

    // Orden fijo por variante: dos lotes concurrentes bloquean filas en el
    // mismo orden y no se cruzan (deadlock).
    const ordered = input.lines
      .map((line, index) => ({ line, index }))
      .sort((a, b) =>
        a.line.variantId === b.line.variantId
          ? a.index - b.index
          : a.line.variantId < b.line.variantId
            ? -1
            : 1,
      );

    const created: Array<{ index: number; movement: StockMovement }> = [];
    const low: StockLowEvent['items'] = [];
    for (const { line, index } of ordered) {
      const variant = variants.get(line.variantId)!;
      const { quantity: stockAfter, minStock } = await this.change(
        input.businessId,
        input.branchId,
        variant,
        line.delta,
      );
      // El UPDATE serializa la fila: el cruce del mínimo se ve una sola vez.
      if (crossedMinimum(stockAfter - line.delta, stockAfter, minStock)) {
        low.push({
          variantId: variant.id,
          productId: variant.product_id,
          productName: variant.product_name,
          variantLabel: variant.label || null,
          quantity: stockAfter,
          minStock: minStock!,
        });
      }
      const movement = this.movements.create({
        business_id: input.businessId,
        branch_id: input.branchId,
        product_id: variant.product_id,
        variant_id: variant.id,
        batch_id: input.batchId ?? null,
        delta: line.delta,
        stock_after: stockAfter,
        type: line.type,
        reason: line.reason ?? null,
        note: line.note ?? null,
        unit_cost:
          line.unitCostCents === null || line.unitCostCents === undefined
            ? null
            : fromCents(line.unitCostCents),
        source_type: input.sourceType,
        source_id: input.sourceId ?? null,
        product_name: variant.product_name,
        variant_label: variant.label || null,
        user_id: input.userId,
        user_name: userName,
      });
      created.push({ index, movement: await this.movements.save(movement) });
    }
    if (low.length) await this.emitLow(input, low);
    return created
      .sort((a, b) => a.index - b.index)
      .map(({ movement }) => movement);
  }

  /**
   * Fija o quita (null) el mínimo de cada variante en la sucursal
   * (INV-R10). Crea la fila de stock si falta.
   */
  async setMinimums(
    businessId: string,
    branchId: string,
    items: Array<{ variantId: string; minStock: number | null }>,
  ): Promise<MinStockRow[]> {
    const variants = await this.variantInfo(
      businessId,
      items.map((item) => item.variantId),
    );
    const result: MinStockRow[] = [];
    const ordered = [...items].sort((a, b) =>
      a.variantId < b.variantId ? -1 : a.variantId > b.variantId ? 1 : 0,
    );
    for (const item of ordered) {
      await this.ensureRow(businessId, branchId, variants.get(item.variantId)!);
      const [rows]: [Array<{ quantity: number; min_stock: number | null }>] =
        await this.stock.query(
          `UPDATE branch_stock SET min_stock = $3, updated_at = now()
           WHERE branch_id = $1 AND variant_id = $2
           RETURNING quantity, min_stock`,
          [branchId, item.variantId, item.minStock],
        );
      result.push({
        variantId: item.variantId,
        quantity: rows[0].quantity,
        minStock: rows[0].min_stock,
      });
    }
    const position = new Map(items.map((item, i) => [item.variantId, i]));
    return result.sort(
      (a, b) => position.get(a.variantId)! - position.get(b.variantId)!,
    );
  }

  /** Cantidades actuales (0 si no hay fila). */
  async quantities(
    branchId: string,
    variantIds: string[],
  ): Promise<Map<string, number>> {
    const result = new Map(variantIds.map((id) => [id, 0]));
    if (!variantIds.length) return result;
    const rows: Array<{ variant_id: string; quantity: number }> =
      await this.stock.query(
        `SELECT variant_id, quantity FROM branch_stock
         WHERE branch_id = $1 AND variant_id = ANY($2)`,
        [branchId, variantIds],
      );
    for (const row of rows) result.set(row.variant_id, row.quantity);
    return result;
  }

  /**
   * Bloquea las filas de stock (creándolas si faltan) hasta el final de la
   * transacción. Para ajustes por conteo: la diferencia se calcula sobre un
   * valor que nadie más puede cambiar mientras tanto.
   */
  async lockQuantities(
    businessId: string,
    branchId: string,
    variantIds: string[],
  ): Promise<Map<string, number>> {
    const unique = [...new Set(variantIds)].sort();
    const variants = await this.variantInfo(businessId, unique);
    for (const id of unique) {
      await this.ensureRow(businessId, branchId, variants.get(id)!);
    }
    const rows: Array<{ variant_id: string; quantity: number }> =
      await this.stock.query(
        `SELECT variant_id, quantity FROM branch_stock
         WHERE branch_id = $1 AND variant_id = ANY($2)
         ORDER BY variant_id FOR UPDATE`,
        [branchId, unique],
      );
    return new Map(rows.map((row) => [row.variant_id, row.quantity]));
  }

  /**
   * Antes de borrar una variante: deja su stock en 0 en cada sucursal con un
   * movimiento `variant_removed` (PRO-R5).
   */
  async removeVariant(input: {
    businessId: string;
    variantId: string;
    productId: string;
    userId: string;
    note?: string;
  }): Promise<StockMovement[]> {
    const rows: Array<{ branch_id: string; quantity: number }> =
      await this.stock.query(
        `SELECT branch_id, quantity FROM branch_stock
         WHERE variant_id = $1 AND quantity > 0
         ORDER BY branch_id FOR UPDATE`,
        [input.variantId],
      );
    const movements: StockMovement[] = [];
    for (const row of rows) {
      movements.push(
        ...(await this.apply({
          businessId: input.businessId,
          branchId: row.branch_id,
          userId: input.userId,
          sourceType: 'product',
          sourceId: input.productId,
          lines: [
            {
              variantId: input.variantId,
              delta: -row.quantity,
              type: 'adjustment',
              reason: 'variant_removed',
              note: input.note ?? null,
            },
          ],
        })),
      );
    }
    return movements;
  }

  private async change(
    businessId: string,
    branchId: string,
    variant: VariantInfo,
    delta: number,
  ): Promise<{ quantity: number; minStock: number | null }> {
    await this.ensureRow(businessId, branchId, variant);
    const updated: [
      Array<{ quantity: number; min_stock: number | null }>,
      number,
    ] = await this.stock.query(
      `UPDATE branch_stock SET quantity = quantity + $3, updated_at = now()
       WHERE branch_id = $1 AND variant_id = $2 AND quantity + $3 >= 0
       RETURNING quantity, min_stock`,
      [branchId, variant.id, delta],
    );
    const row = updated[0]?.[0];
    if (row) return { quantity: row.quantity, minStock: row.min_stock };

    const [current] = await this.quantitiesList(branchId, [variant.id]);
    throw conflict('insufficientStock', 'Not enough stock', {
      lines: [
        {
          variantId: variant.id,
          productId: variant.product_id,
          productName: variant.product_name,
          variantLabel: variant.label || null,
          available: current ?? 0,
          requested: -delta,
        },
      ],
    });
  }

  /** Avisa después del commit (nunca algo que se revierte). */
  private async emitLow(input: ApplyStockInput, items: StockLowEvent['items']) {
    const [branch]: Array<{ name: string }> = await this.stock.query(
      `SELECT name FROM branches WHERE id = $1`,
      [input.branchId],
    );
    const event: StockLowEvent = {
      businessId: input.businessId,
      branchId: input.branchId,
      branchName: branch?.name ?? '',
      items,
    };
    afterCommit(() => this.events.emit(DOMAIN_EVENTS.stockLow, event));
  }

  private async ensureRow(
    businessId: string,
    branchId: string,
    variant: VariantInfo,
  ): Promise<void> {
    await this.stock.query(
      `INSERT INTO branch_stock (branch_id, variant_id, business_id, product_id, quantity)
       VALUES ($1, $2, $3, $4, 0) ON CONFLICT DO NOTHING`,
      [branchId, variant.id, businessId, variant.product_id],
    );
  }

  private async quantitiesList(branchId: string, variantIds: string[]) {
    const map = await this.quantities(branchId, variantIds);
    return variantIds.map((id) => map.get(id));
  }

  private async variantInfo(
    businessId: string,
    variantIds: string[],
  ): Promise<Map<string, VariantInfo>> {
    const unique = [...new Set(variantIds)];
    const rows: VariantInfo[] = await this.stock.query(
      `SELECT v.id, v.product_id, v.label, p.name AS product_name
       FROM product_variants v JOIN products p ON p.id = v.product_id
       WHERE v.business_id = $1 AND v.id = ANY($2)`,
      [businessId, unique],
    );
    const map = new Map(rows.map((row) => [row.id, row]));
    const missing = unique.find((id) => !map.has(id));
    if (missing) {
      throw notFound('variantNotFound', 'Variant not found', {
        variantId: missing,
      });
    }
    return map;
  }

  private async userName(userId: string): Promise<string> {
    const [row]: Array<{ display_name: string }> = await this.stock.query(
      `SELECT display_name FROM users WHERE id = $1`,
      [userId],
    );
    return row?.display_name ?? 'Usuario';
  }
}
