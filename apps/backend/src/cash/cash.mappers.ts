import { centsToNumber, toCents } from '../common/money/money';
import type { ApiCashMovementReason } from './dtos/cash.dtos';
import type {
  CashMovement,
  CashMovementReason,
} from './entities/cash-movement.entity';
import type {
  CashSession,
  CashSessionStatus,
  CloseSnapshot,
} from './entities/cash-session.entity';

const REASON_TO_API: Record<CashMovementReason, ApiCashMovementReason> = {
  change_fund: 'changeFund',
  expense: 'expense',
  withdrawal: 'withdrawal',
  supplier_payment: 'supplierPayment',
  other: 'other',
};

export const toDbCashReason = (reason: ApiCashMovementReason) =>
  (Object.keys(REASON_TO_API) as CashMovementReason[]).find(
    (key) => REASON_TO_API[key] === reason,
  )!;

/** numeric de Postgres → número en Bs (o null). */
export const money = (value: string | null): number | null =>
  value === null ? null : centsToNumber(toCents(value));

export interface CashSessionDto {
  id: string;
  branchId: string;
  cashRegister: { id: string; name: string };
  status: CashSessionStatus;
  openedAt: string;
  openingAmount: number;
  openedBy: { id: string; name: string };
  closedAt: string | null;
  closedBy: { id: string; name: string } | null;
  countedAmount: number | null;
  /** Solo en sesiones cerradas (el de una abierta va en `summary`). */
  expectedAmount: number | null;
  difference: number | null;
  closingNote: string | null;
  snapshot: CloseSnapshot | null;
}

/** La sesión con `cash_register`, `opener` y `closer` cargados. */
export function toCashSessionDto(session: CashSession): CashSessionDto {
  return {
    id: session.id,
    branchId: session.branch_id,
    cashRegister: {
      id: session.cash_register_id,
      name: session.cash_register.name,
    },
    status: session.status,
    openedAt: session.opened_at.toISOString(),
    openingAmount: money(session.opening_amount)!,
    openedBy: { id: session.opened_by, name: session.opener.display_name },
    closedAt: session.closed_at?.toISOString() ?? null,
    closedBy:
      session.closed_by && session.closer
        ? { id: session.closed_by, name: session.closer.display_name }
        : null,
    countedAmount: money(session.counted_amount),
    expectedAmount: money(session.expected_amount),
    difference: money(session.difference),
    closingNote: session.closing_note,
    snapshot: session.close_snapshot,
  };
}

export interface CashMovementDto {
  id: string;
  sessionId: string;
  type: 'in' | 'out';
  amount: number;
  reason: ApiCashMovementReason;
  description: string | null;
  photoUrl: string | null;
  userId: string;
  userName: string;
  createdAt: string;
}

export function toCashMovementDto(
  movement: CashMovement,
  photoUrls: Map<string, string>,
): CashMovementDto {
  return {
    id: movement.id,
    sessionId: movement.session_id,
    type: movement.type,
    amount: money(movement.amount)!,
    reason: REASON_TO_API[movement.reason],
    description: movement.description,
    photoUrl: movement.photo_file_id
      ? (photoUrls.get(movement.photo_file_id) ?? null)
      : null,
    userId: movement.user_id,
    userName: movement.user_name,
    createdAt: movement.created_at.toISOString(),
  };
}
