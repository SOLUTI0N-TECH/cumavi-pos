import { Injectable } from '@nestjs/common';
import { InjectRepository } from '@nestjs/typeorm';
import { Repository } from 'typeorm';
import { fromCents, toCents } from '../common/money/money';
import { BranchStock } from './entities/branch-stock.entity';

export interface ReceivedCostLine {
  variantId: string;
  /** Unidades que entran (> 0). */
  quantity: number;
  unitCostCents: number;
}

export type CostUpdateMode = 'last' | 'average' | 'manual';

/**
 * Costo nuevo de una variante (INV-R6, COM-R5). `average` pondera con el stock
 * de todo el negocio antes del ingreso; sin stock, queda el costo nuevo.
 */
export function nextCostCents(
  mode: CostUpdateMode,
  current: { costCents: number; stock: number },
  received: { quantity: number; unitCostCents: number },
): number {
  if (mode === 'manual') return current.costCents;
  if (mode === 'last' || current.stock <= 0) return received.unitCostCents;
  return Math.round(
    (current.stock * current.costCents +
      received.quantity * received.unitCostCents) /
      (current.stock + received.quantity),
  );
}

/**
 * Actualiza el costo de las variantes al recibir mercadería (ingreso rápido y
 * recepciones de compras), según `business_settings.cost_update_mode`.
 * Llamar dentro de la transacción y **antes** de `StockService.apply`.
 */
@Injectable()
export class CostService {
  constructor(
    @InjectRepository(BranchStock)
    private readonly stock: Repository<BranchStock>,
  ) {}

  async applyReceiptCosts(
    businessId: string,
    lines: ReceivedCostLine[],
  ): Promise<void> {
    if (!lines.length) return;
    const [settings]: Array<{ cost_update_mode: CostUpdateMode }> =
      await this.stock.query(
        `SELECT cost_update_mode FROM business_settings WHERE business_id = $1`,
        [businessId],
      );
    const mode = settings?.cost_update_mode ?? 'last';
    if (mode === 'manual') return;

    // Bloquear las variantes (en orden) serializa dos recepciones de la misma
    // variante: la segunda promedia con el costo y el stock ya actualizados.
    const ids = [...new Set(lines.map((l) => l.variantId))].sort();
    await this.stock.query(
      `SELECT id FROM product_variants WHERE id = ANY($1) ORDER BY id FOR UPDATE`,
      [ids],
    );

    // Varias líneas de la misma variante se aplican en orden.
    const pending = new Map<string, number>();
    for (const line of lines) {
      const [row]: Array<{ cost: string; total: string }> =
        await this.stock.query(
          `SELECT v.cost, COALESCE(SUM(bs.quantity), 0) AS total
           FROM product_variants v
           LEFT JOIN branch_stock bs ON bs.variant_id = v.id
           WHERE v.id = $1 GROUP BY v.cost`,
          [line.variantId],
        );
      if (!row) continue;
      const before = pending.get(line.variantId) ?? 0;
      const cents = nextCostCents(
        mode,
        { costCents: toCents(row.cost), stock: Number(row.total) + before },
        line,
      );
      pending.set(line.variantId, before + line.quantity);
      await this.stock.query(
        `UPDATE product_variants SET cost = $2, updated_at = now() WHERE id = $1`,
        [line.variantId, fromCents(cents)],
      );
    }
  }
}
