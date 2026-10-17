import { mockStockMovements, mockStockRows } from '@/panel/features/inventory/data/mock-inventory-repository';
import type { StockRow } from '@/panel/features/inventory/domain/stock';
import { boliviaToday } from '@/panel/shared/dates';
import { boliviaTime } from '@/panel/shared/mock-time';
import {
  orderTotals,
  paymentStatusOf,
  type PurchaseLine,
  type PurchaseOrder,
  type PurchasePayment,
  statusAfterReceipt,
} from '../domain/purchase';
import type { Supplier } from '../domain/supplier';

// Demo suppliers and purchase orders. The three received orders are built
// from the `purchase` movements of the inventory demo (OC-0001 to OC-0003),
// so the stock history and the orders always agree.

export type StoredSupplier = Omit<Supplier, 'orderCount' | 'due'>;

export interface PurchasesState {
  suppliers: StoredSupplier[];
  orders: PurchaseOrder[];
  /** Idempotency-Key → result, as the API replays a repeated request. */
  replies: Map<string, unknown>;
}

const states = new Map<string, PurchasesState>();

export function mockPurchasesState(businessId: string): PurchasesState {
  let state = states.get(businessId);
  if (!state) {
    state = businessId === 'business-illimani' ? seed(businessId) : { suppliers: [], orders: [], replies: new Map() };
    states.set(businessId, state);
  }
  return state;
}

export function resetMockPurchases(businessId: string): void {
  states.delete(businessId);
}

const supplier = (fields: Partial<StoredSupplier> & Pick<StoredSupplier, 'id' | 'name'>, daysAgo: number): StoredSupplier => ({
  taxId: null,
  contactName: null,
  phone: null,
  email: null,
  address: null,
  note: null,
  isActive: true,
  createdAt: boliviaTime(10, 0, daysAgo),
  ...fields,
});

const SUPPLIERS: StoredSupplier[] = [
  supplier(
    {
      id: 'supplier-textiles',
      name: 'Textiles Andinos',
      taxId: '1023456019',
      contactName: 'Marcelo Apaza',
      phone: '71234567',
      email: 'ventas@textilesandinos.bo',
      address: 'Av. Buenos Aires 1234, La Paz',
      note: 'Entrega los martes. Crédito a 15 días.',
    },
    90,
  ),
  supplier(
    {
      id: 'supplier-calzados',
      name: 'Calzados del Sur',
      taxId: '4567891012',
      contactName: 'Julia Rojas',
      phone: '72598431',
      address: 'Av. Blanco Galindo km 4, Cochabamba',
      note: 'Pedido mínimo de 12 pares.',
    },
    75,
  ),
  supplier(
    {
      id: 'supplier-illampu',
      name: 'Importadora Illampu',
      taxId: '3021547018',
      contactName: 'Fernando Quisbert',
      phone: '22456789',
      email: 'pedidos@illampu.com.bo',
      address: 'Calle Illampu 765, La Paz',
    },
    60,
  ),
  supplier({ id: 'supplier-kollasuyo', name: 'Cueros Kollasuyo', phone: '76012345', isActive: false, note: 'Ya no trabaja con nosotros.' }, 120),
];

const SUPPLIER_OF = Object.fromEntries(SUPPLIERS.map((item) => [item.id, item]));

function payment(id: string, methodId: string, methodName: string, amount: number, createdAt: string, reference: string | null): PurchasePayment {
  return {
    id,
    paymentMethodId: methodId,
    methodName,
    amount,
    reference,
    cashSessionId: null,
    cashRegisterName: null,
    userName: 'Valeria Quispe',
    createdAt,
  };
}

function lineOf(row: Pick<StockRow, 'variantId' | 'productId' | 'productName' | 'variantLabel' | 'sku'>, id: string, quantity: number, unitCost: number): PurchaseLine {
  return {
    id,
    variantId: row.variantId,
    productId: row.productId,
    productName: row.productName,
    variantLabel: row.variantLabel,
    sku: row.sku,
    quantity,
    unitCost,
    discount: 0,
    quantityReceived: 0,
  };
}

function order(
  fields: Pick<PurchaseOrder, 'id' | 'number' | 'supplierId' | 'branchId' | 'lines' | 'createdAt'> & Partial<PurchaseOrder>,
): PurchaseOrder {
  const supplierOf = SUPPLIER_OF[fields.supplierId]!;
  const totals = orderTotals({ lines: fields.lines, discount: fields.discount ?? 0, tax: fields.tax ?? 0 });
  const paid = (fields.payments ?? []).reduce((sum, item) => sum + Math.round(item.amount * 100), 0) / 100;
  return {
    status: 'confirmed',
    supplierName: supplierOf.name,
    supplierPhone: supplierOf.phone,
    expectedDate: null,
    dueDate: null,
    note: null,
    closedWithPending: false,
    cancelReason: null,
    createdBy: 'Rosa Condori',
    confirmedAt: fields.createdAt,
    confirmedBy: 'Valeria Quispe',
    closedAt: null,
    closedBy: null,
    receipts: [],
    payments: [],
    ...fields,
    ...totals,
    paid,
    paymentStatus: paymentStatusOf(totals.total, paid),
  };
}

function seed(businessId: string): PurchasesState {
  const movements = mockStockMovements(businessId).filter(
    (movement) => movement.type === 'purchase' && movement.sourceId?.startsWith('purchase-seed-'),
  );
  const c1 = mockStockRows(businessId, 'branch-c1');
  const c2 = mockStockRows(businessId, 'branch-c2');
  const skuOf = (variantId: string) => c1.find((row) => row.variantId === variantId)?.sku ?? null;
  /** Lines and the receipt of a seeded order, from its movements; `ordered` multiplies what was ordered. */
  const received = (number: number, ordered = 1) => {
    const ofOrder = movements.filter((movement) => movement.sourceId === `purchase-seed-${number}`);
    const lines = ofOrder.map((movement, index) => ({
      ...lineOf(
        { ...movement, sku: skuOf(movement.variantId) },
        `po-line-${number}-${index + 1}`,
        movement.delta * ordered,
        movement.unitCost ?? 0,
      ),
      quantityReceived: movement.delta,
    }));
    const at = ofOrder[0]?.createdAt ?? new Date().toISOString();
    return {
      lines,
      at,
      receipts: ofOrder.length
        ? [
            {
              id: `po-receipt-${number}`,
              lines: lines.map((line) => ({ orderLineId: line.id, quantity: line.quantityReceived })),
              note: number === 3 ? 'Llegó la mitad; el resto la próxima semana.' : null,
              userName: ofOrder[0]!.userName,
              createdAt: at,
            },
          ]
        : [],
    };
  };
  const day = (daysAgo: number, hour = 10) => boliviaTime(hour, 0, daysAgo);
  const orders: PurchaseOrder[] = [];

  const first = received(1);
  orders.push(
    order({
      id: 'purchase-seed-1',
      number: 'OC-0001',
      supplierId: 'supplier-textiles',
      branchId: 'branch-c1',
      lines: first.lines,
      createdAt: day(22),
      expectedDate: boliviaToday(20),
      dueDate: boliviaToday(5),
      status: statusAfterReceipt(first.lines),
      receipts: first.receipts,
      closedAt: first.at,
      closedBy: first.receipts[0]?.userName ?? null,
      note: 'Reposición de temporada',
    }),
  );
  const firstOrder = orders[0]!;
  firstOrder.payments = [payment('po-payment-1', 'method-transfer', 'Transferencia', firstOrder.total, day(8, 16), 'BNB 448120')];
  Object.assign(firstOrder, { paid: firstOrder.total, paymentStatus: 'paid' });

  const second = received(2);
  const secondTotals = orderTotals({ lines: second.lines, discount: 20, tax: 0 });
  const advance = Math.round(secondTotals.total / 2);
  orders.push(
    order({
      id: 'purchase-seed-2',
      number: 'OC-0002',
      supplierId: 'supplier-calzados',
      branchId: 'branch-c1',
      lines: second.lines,
      discount: 20,
      createdAt: day(14),
      expectedDate: boliviaToday(12),
      dueDate: boliviaToday(-4),
      status: statusAfterReceipt(second.lines),
      receipts: second.receipts,
      closedAt: second.at,
      closedBy: second.receipts[0]?.userName ?? null,
      payments: [payment('po-payment-2', 'method-qr', 'QR Simple', advance, day(12, 15), 'QR 99120871')],
    }),
  );

  const third = received(3, 2);
  orders.push(
    order({
      id: 'purchase-seed-3',
      number: 'OC-0003',
      supplierId: 'supplier-textiles',
      branchId: 'branch-c2',
      lines: third.lines,
      createdAt: day(7),
      expectedDate: boliviaToday(5),
      dueDate: boliviaToday(2),
      status: statusAfterReceipt(third.lines),
      receipts: third.receipts,
    }),
  );

  // Restock of what runs low in Sopocachi, on its way.
  const low = [...c1].sort((a, b) => a.stock - b.stock).slice(0, 3);
  const costOf = (row: StockRow) => row.unitCost ?? 50;
  orders.push(
    order({
      id: 'purchase-seed-4',
      number: 'OC-0004',
      supplierId: 'supplier-illampu',
      branchId: 'branch-c1',
      lines: low.map((row, index) => lineOf(row, `po-line-4-${index + 1}`, index === 2 ? 4 : 6, costOf(row))),
      tax: 0,
      createdAt: day(1, 11),
      expectedDate: boliviaToday(-2),
      dueDate: boliviaToday(-17),
      note: 'Traer en cajas separadas por talla.',
      payments: [payment('po-payment-4', 'method-qr', 'QR Simple', 150, day(1, 12), 'QR 99133402')],
    }),
  );

  orders.push(
    order({
      id: 'purchase-seed-5',
      number: 'OC-0005',
      supplierId: 'supplier-kollasuyo',
      branchId: 'branch-c1',
      lines: c1.slice(-1).map((row) => lineOf(row, 'po-line-5-1', 5, costOf(row))),
      status: 'cancelled',
      createdAt: day(1, 15),
      confirmedAt: null,
      confirmedBy: null,
      cancelReason: 'El proveedor ya no trabaja ese modelo.',
      closedAt: day(1, 16),
      closedBy: 'Valeria Quispe',
    }),
  );

  orders.push(
    order({
      id: 'purchase-seed-6',
      number: 'OC-0006',
      supplierId: 'supplier-calzados',
      branchId: 'branch-c2',
      lines: c2.slice(0, 2).map((row, index) => lineOf(row, `po-line-6-${index + 1}`, 12, costOf(row))),
      status: 'draft',
      createdAt: new Date(Date.now() - 2 * 60 * 60 * 1000).toISOString(),
      confirmedAt: null,
      confirmedBy: null,
      createdBy: 'Carla Mamani',
    }),
  );

  return { suppliers: SUPPLIERS.map((item) => ({ ...item })), orders, replies: new Map() };
}
