import { centsToNumber, toCents } from '../common/money/money';
import type {
  AdjustmentReason,
  StockMovement,
  StockMovementType,
} from './entities/stock-movement.entity';

/** Tipos de movimiento con los nombres de la app (`StockMovementType`). */
export const API_MOVEMENT_TYPES = [
  'initial',
  'purchase',
  'adjustment',
  'sale',
  'cancellation',
  'saleReturn',
  'transferOut',
  'transferIn',
] as const;
export type ApiMovementType = (typeof API_MOVEMENT_TYPES)[number];

const TO_API: Record<StockMovementType, ApiMovementType> = {
  initial: 'initial',
  purchase: 'purchase',
  adjustment: 'adjustment',
  sale: 'sale',
  cancellation: 'cancellation',
  return: 'saleReturn',
  transfer_out: 'transferOut',
  transfer_in: 'transferIn',
};

export const toDbMovementType = (type: ApiMovementType): StockMovementType =>
  (Object.entries(TO_API).find(([, api]) => api === type)?.[0] ??
    type) as StockMovementType;

const REASON_TO_API: Record<AdjustmentReason, string> = {
  count: 'count',
  damage: 'damage',
  loss: 'loss',
  other: 'other',
  variant_removed: 'variantRemoved',
};

export interface StockMovementDto {
  id: string;
  branchId: string;
  productId: string;
  productName: string;
  /** null en productos simples. */
  variantId: string | null;
  variantLabel: string | null;
  delta: number;
  stockAfter: number;
  type: ApiMovementType;
  reason: string | null;
  note: string | null;
  unitCost: number | null;
  batchId: string | null;
  sourceType: string;
  sourceId: string | null;
  /** Venta de origen (ventas, anulaciones y devoluciones). */
  saleId: string | null;
  userName: string;
  createdAt: string;
}

export function toStockMovementDto(movement: StockMovement): StockMovementDto {
  return {
    id: movement.id,
    branchId: movement.branch_id,
    productId: movement.product_id,
    productName: movement.product_name,
    // La variante por defecto (producto simple) no tiene label.
    variantId: movement.variant_label ? movement.variant_id : null,
    variantLabel: movement.variant_label,
    delta: movement.delta,
    stockAfter: movement.stock_after,
    type: TO_API[movement.type],
    reason: movement.reason ? REASON_TO_API[movement.reason] : null,
    note: movement.note,
    unitCost:
      movement.unit_cost === null
        ? null
        : centsToNumber(toCents(movement.unit_cost)),
    batchId: movement.batch_id,
    sourceType: movement.source_type,
    sourceId: movement.source_id,
    saleId:
      movement.source_type === 'sale' || movement.source_type === 'sale_return'
        ? movement.source_id
        : null,
    userName: movement.user_name,
    createdAt: movement.created_at.toISOString(),
  };
}
