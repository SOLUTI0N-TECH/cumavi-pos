import { mockCashSessions } from '@/panel/features/cash/data/mock-cash-repository';
import { mockStockMovements } from '@/panel/features/inventory/data/mock-inventory-repository';
import { mockPurchasesState } from '@/panel/features/purchases/data/demo-purchases';
import { mockSalesState } from '@/panel/features/sales/data/demo-sales';
import { mockTeamState } from '@/panel/features/team/data/demo-team';
import { boliviaDate } from '@/panel/shared/dates';
import { mockDelay } from '@/panel/shared/mock-delay';
import { actionsOf, type AuditEntry, type AuditQuery, type AuditRepository } from '../domain/audit';

// Demo audit log, read from the other demo data so it always agrees with it:
// voids and returns of the sales, stock adjustments, closings with a cash
// difference, purchase confirmations, cancellations and payments, and the
// team and role changes (demo-team.ts).

const blank = { note: null, amount: null, quantity: null, from: null, to: null } as const;

function entriesOf(businessId: string): AuditEntry[] {
  const sales = mockSalesState(businessId);
  const fromSales = sales.flatMap((sale): AuditEntry[] => [
    ...(sale.status === 'cancelled' && sale.cancelledAt
      ? [
          {
            ...blank,
            id: `audit-${sale.id}-cancel`,
            at: sale.cancelledAt,
            action: 'sale.cancelled' as const,
            actorName: sale.cancelledBy ?? sale.cashierName,
            branchId: sale.branchId,
            target: sale.number,
            targetPath: `ventas/${sale.id}/`,
            note: sale.cancelReason,
            amount: sale.total,
          },
        ]
      : []),
    ...sale.returns.map((item) => ({
      ...blank,
      id: `audit-${item.id}`,
      at: item.createdAt,
      action: 'sale.returned' as const,
      actorName: item.userName,
      branchId: sale.branchId,
      target: sale.number,
      targetPath: `ventas/${sale.id}/`,
      note: item.reason,
      amount: item.refundAmount,
    })),
  ]);
  const fromStock = mockStockMovements(businessId)
    .filter((movement) => movement.type === 'adjustment')
    .map((movement) => ({
      ...blank,
      id: `audit-${movement.id}`,
      at: movement.createdAt,
      action: 'stock.adjusted' as const,
      actorName: movement.userName,
      branchId: movement.branchId,
      target: movement.variantLabel ? `${movement.productName} · ${movement.variantLabel}` : movement.productName,
      targetPath: `inventario/movimientos/?variante=${encodeURIComponent(movement.variantId)}`,
      note: movement.note,
      quantity: movement.delta,
    }));
  const fromCash = mockCashSessions(businessId)
    .filter((session) => session.status === 'closed' && session.closedAt && (session.difference ?? 0) !== 0)
    .map((session) => ({
      ...blank,
      id: `audit-${session.id}`,
      at: session.closedAt!,
      action: 'cash.closed_with_difference' as const,
      actorName: session.closedBy ?? session.openedBy,
      branchId: session.branchId,
      target: session.cashRegisterName,
      targetPath: `caja/sesiones/${session.id}/?sucursal=${session.branchId}`,
      note: session.note,
      amount: session.difference,
    }));
  const fromPurchases = mockPurchasesState(businessId).orders.flatMap((order): AuditEntry[] => {
    const base = { ...blank, branchId: order.branchId, target: order.number, targetPath: `compras/${order.id}/` };
    return [
      ...(order.confirmedAt
        ? [
            {
              ...base,
              id: `audit-${order.id}-confirm`,
              at: order.confirmedAt,
              action: 'purchase.confirmed' as const,
              actorName: order.confirmedBy ?? order.createdBy,
              note: order.supplierName,
              amount: order.total,
            },
          ]
        : []),
      ...(order.cancelReason && order.closedAt
        ? [
            {
              ...base,
              id: `audit-${order.id}-cancel`,
              at: order.closedAt,
              action: order.closedWithPending ? ('purchase.closed' as const) : ('purchase.cancelled' as const),
              actorName: order.closedBy ?? order.createdBy,
              note: order.cancelReason,
            },
          ]
        : []),
      ...order.payments.map((payment) => ({
        ...base,
        id: `audit-${payment.id}`,
        at: payment.createdAt,
        action: 'purchase.paid' as const,
        actorName: payment.userName,
        note: [payment.methodName, payment.cashRegisterName].filter(Boolean).join(' · '),
        amount: payment.amount,
      })),
    ];
  });
  return [...fromSales, ...fromStock, ...fromCash, ...fromPurchases, ...mockTeamState(businessId).log];
}

export class MockAuditRepository implements AuditRepository {
  constructor(
    private readonly businessId: string,
    private readonly delay: () => Promise<void> = mockDelay,
  ) {}

  async list(query: AuditQuery): Promise<{ items: AuditEntry[]; nextCursor: string | null }> {
    await this.delay();
    const actions = query.group ? new Set(actionsOf(query.group)) : null;
    const matching = entriesOf(this.businessId)
      .filter((entry) => !actions || actions.has(entry.action))
      .filter((entry) => !query.from || boliviaDate(entry.at) >= query.from)
      .filter((entry) => !query.to || boliviaDate(entry.at) <= query.to)
      .sort((a, b) => b.at.localeCompare(a.at));
    const start = Number(query.cursor ?? 0) || 0;
    const next = start + query.limit;
    return { items: matching.slice(start, next), nextCursor: next < matching.length ? String(next) : null };
  }
}
