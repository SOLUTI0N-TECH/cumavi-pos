import type { CashSession } from '@/panel/features/cash/domain/cash';
import type { PaymentMethodType } from '@/panel/features/payment-methods/domain/payment-method';
import type { Payable } from '@/panel/features/purchases/domain/purchase';
import type { Sale } from '@/panel/features/sales/domain/sale';
import { boliviaDate } from '@/panel/shared/dates';

// Reports of the business (docs/modulos/reportes.md, B10). The backend will
// compute them (REP-R4); these pure functions say what each number means and
// are what the demo data runs on. Days are Bolivian dates (REP-R1), voided
// sales never count and returns subtract on the day they happen (REP-R2).

export type GroupBy = 'day' | 'week' | 'month';

export const GROUP_BYS: readonly GroupBy[] = ['day', 'week', 'month'];

export interface ReportQuery {
  /** `YYYY-MM-DD`, both inclusive. */
  from: string;
  to: string;
  /** Every branch when absent. */
  branchId?: string;
}

export type RangePreset = 'today' | '7d' | '30d' | 'thisMonth' | 'lastMonth';

export const RANGE_PRESETS: readonly RangePreset[] = ['today', '7d', '30d', 'thisMonth', 'lastMonth'];

const DAY = 24 * 60 * 60 * 1000;
const toDate = (day: string) => new Date(`${day}T00:00:00Z`);
const dayOf = (date: Date) => date.toISOString().slice(0, 10);
const addDays = (day: string, days: number) => dayOf(new Date(toDate(day).getTime() + days * DAY));
const cents = (amount: number) => Math.round(amount * 100);
const fromCents = (value: number) => Math.round(value) / 100;

export function rangeOf(preset: RangePreset, today: string): { from: string; to: string } {
  const date = toDate(today);
  switch (preset) {
    case 'today':
      return { from: today, to: today };
    case '7d':
      return { from: addDays(today, -6), to: today };
    case '30d':
      return { from: addDays(today, -29), to: today };
    case 'thisMonth':
      return { from: dayOf(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 1))), to: today };
    case 'lastMonth':
      return {
        from: dayOf(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth() - 1, 1))),
        to: dayOf(new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), 0))),
      };
  }
}

/** Key of the period a day falls in: the day, the Monday of its week, or `YYYY-MM`. */
export function periodKey(day: string, groupBy: GroupBy): string {
  if (groupBy === 'day') return day;
  if (groupBy === 'month') return day.slice(0, 7);
  const weekday = (toDate(day).getUTCDay() + 6) % 7;
  return addDays(day, -weekday);
}

/** Every period between two days, so a chart shows the empty ones too. */
export function periodsBetween(from: string, to: string, groupBy: GroupBy): string[] {
  const keys: string[] = [];
  for (let day = from; day <= to; day = addDays(day, 1)) {
    const key = periodKey(day, groupBy);
    if (keys[keys.length - 1] !== key) keys.push(key);
  }
  return keys;
}

/** A sold line (positive) or a returned one (negative) on its day. */
export interface LineEvent {
  day: string;
  branchId: string;
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  sku: string | null;
  units: number;
  net: number;
  /** Units × the cost saved in the sale; null when the line had no cost. */
  cost: number | null;
}

const inRange = (day: string, query: ReportQuery) => day >= query.from && day <= query.to;
const ofBranch = (sale: Pick<Sale, 'branchId'>, query: ReportQuery) => !query.branchId || sale.branchId === query.branchId;

/** REP-R2 as line events: lines of the sales of the range, minus the returns of the range. */
export function lineEvents(sales: readonly Sale[], query: ReportQuery): LineEvent[] {
  const events: LineEvent[] = [];
  for (const sale of sales.filter((candidate) => candidate.status !== 'cancelled' && ofBranch(candidate, query))) {
    const soldOn = boliviaDate(sale.soldAt);
    for (const line of sale.lines) {
      if (inRange(soldOn, query)) {
        events.push({
          day: soldOn,
          branchId: sale.branchId,
          productId: line.productId,
          productName: line.productName,
          variantId: line.variantId,
          variantLabel: line.variantLabel,
          sku: line.sku,
          units: line.quantity,
          net: line.total,
          cost: line.unitCost === null || line.unitCost === undefined ? null : fromCents(cents(line.unitCost) * line.quantity),
        });
      }
    }
    for (const item of sale.returns) {
      const returnedOn = boliviaDate(item.createdAt);
      if (!inRange(returnedOn, query)) continue;
      for (const returned of item.lines) {
        const line = sale.lines.find((candidate) => candidate.id === returned.saleLineId);
        if (!line) continue;
        events.push({
          day: returnedOn,
          branchId: sale.branchId,
          productId: line.productId,
          productName: line.productName,
          variantId: line.variantId,
          variantLabel: line.variantLabel,
          sku: line.sku,
          units: -returned.quantity,
          net: -returned.amount,
          cost:
            line.unitCost === null || line.unitCost === undefined ? null : -fromCents(cents(line.unitCost) * returned.quantity),
        });
      }
    }
  }
  return events;
}

export interface SalesTotals {
  /** Sales of the range that were not voided. */
  count: number;
  /** Before the sale discounts. */
  gross: number;
  discounts: number;
  refunds: number;
  /** Sales totals − refunds of the range. */
  net: number;
  /** Net per sale. */
  average: number;
  units: number;
  cancelledCount: number;
  cancelledTotal: number;
}

export interface SalesReport {
  totals: SalesTotals;
  series: { period: string; count: number; net: number }[];
  byBranch: { branchId: string; count: number; net: number }[];
  /** Collected per payment method, minus what was refunded with it. */
  byMethod: { name: string; type: PaymentMethodType; count: number; amount: number }[];
  bySeller: { name: string; count: number; net: number }[];
  byCategory: { categoryId: string; name: string; units: number; net: number }[];
}

export interface CategoryLookup {
  categoryOf: (productId: string) => string;
  categoryName: (categoryId: string) => string;
}

function addTo<T extends object>(map: Map<string, T>, key: string, empty: () => T, add: (item: T) => void): void {
  const item = map.get(key) ?? empty();
  add(item);
  map.set(key, item);
}

const byNetDesc = <T extends { net: number }>(items: T[]) => items.sort((a, b) => b.net - a.net);

export function salesReport(sales: readonly Sale[], query: ReportQuery, groupBy: GroupBy, lookup: CategoryLookup): SalesReport {
  const ofQuery = sales.filter((sale) => ofBranch(sale, query));
  const sold = ofQuery.filter((sale) => inRange(boliviaDate(sale.soldAt), query));
  const live = sold.filter((sale) => sale.status !== 'cancelled');
  const cancelled = sold.filter((sale) => sale.status === 'cancelled');
  const refunds = ofQuery
    .filter((sale) => sale.status !== 'cancelled')
    .flatMap((sale) => sale.returns.map((item) => ({ sale, item })))
    .filter(({ item }) => inRange(boliviaDate(item.createdAt), query));

  const series = new Map(periodsBetween(query.from, query.to, groupBy).map((period) => [period, { period, count: 0, net: 0 }]));
  const branches = new Map<string, { branchId: string; count: number; net: number }>();
  const sellers = new Map<string, { name: string; count: number; net: number }>();
  const methods = new Map<string, { name: string; type: PaymentMethodType; count: number; amount: number }>();
  for (const sale of live) {
    const period = periodKey(boliviaDate(sale.soldAt), groupBy);
    addTo(series, period, () => ({ period, count: 0, net: 0 }), (item) => {
      item.count += 1;
      item.net += cents(sale.total);
    });
    addTo(branches, sale.branchId, () => ({ branchId: sale.branchId, count: 0, net: 0 }), (item) => {
      item.count += 1;
      item.net += cents(sale.total);
    });
    addTo(sellers, sale.cashierName, () => ({ name: sale.cashierName, count: 0, net: 0 }), (item) => {
      item.count += 1;
      item.net += cents(sale.total);
    });
    for (const payment of sale.payments) {
      addTo(methods, payment.name, () => ({ name: payment.name, type: payment.type, count: 0, amount: 0 }), (item) => {
        item.count += 1;
        item.amount += cents(payment.amount);
      });
    }
  }
  for (const { sale, item } of refunds) {
    const period = periodKey(boliviaDate(item.createdAt), groupBy);
    const amount = cents(item.refundAmount);
    addTo(series, period, () => ({ period, count: 0, net: 0 }), (entry) => {
      entry.net -= amount;
    });
    addTo(branches, sale.branchId, () => ({ branchId: sale.branchId, count: 0, net: 0 }), (entry) => {
      entry.net -= amount;
    });
    addTo(sellers, sale.cashierName, () => ({ name: sale.cashierName, count: 0, net: 0 }), (entry) => {
      entry.net -= amount;
    });
    const method = sale.payments.find((payment) => payment.name === item.refundMethodName);
    addTo(
      methods,
      item.refundMethodName,
      () => ({ name: item.refundMethodName, type: method?.type ?? 'cash', count: 0, amount: 0 }),
      (entry) => {
        entry.amount -= amount;
      },
    );
  }

  const categories = new Map<string, { categoryId: string; name: string; units: number; net: number }>();
  const events = lineEvents(sales, query);
  for (const event of events) {
    const categoryId = lookup.categoryOf(event.productId);
    addTo(categories, categoryId, () => ({ categoryId, name: lookup.categoryName(categoryId), units: 0, net: 0 }), (item) => {
      item.units += event.units;
      item.net += cents(event.net);
    });
  }

  const totalSold = live.reduce((sum, sale) => sum + cents(sale.total), 0);
  const refunded = refunds.reduce((sum, { item }) => sum + cents(item.refundAmount), 0);
  const net = totalSold - refunded;
  const money = <T extends { net: number }>(item: T): T => ({ ...item, net: fromCents(item.net) });
  return {
    totals: {
      count: live.length,
      gross: fromCents(live.reduce((sum, sale) => sum + cents(sale.subtotal), 0)),
      discounts: fromCents(live.reduce((sum, sale) => sum + cents(sale.discount), 0)),
      refunds: fromCents(refunded),
      net: fromCents(net),
      average: live.length ? fromCents(net / live.length) : 0,
      units: events.reduce((sum, event) => sum + event.units, 0),
      cancelledCount: cancelled.length,
      cancelledTotal: fromCents(cancelled.reduce((sum, sale) => sum + cents(sale.total), 0)),
    },
    series: [...series.values()].sort((a, b) => a.period.localeCompare(b.period)).map(money),
    byBranch: byNetDesc([...branches.values()].map(money)),
    byMethod: [...methods.values()].map((item) => ({ ...item, amount: fromCents(item.amount) })).sort((a, b) => b.amount - a.amount),
    bySeller: byNetDesc([...sellers.values()].map(money)),
    byCategory: byNetDesc([...categories.values()].map(money)),
  };
}

export type ProductSort = 'units' | 'net' | 'margin';

export const PRODUCT_SORTS: readonly ProductSort[] = ['units', 'net', 'margin'];

export interface ProductReportRow {
  productId: string;
  productName: string;
  variantId: string;
  variantLabel: string;
  sku: string | null;
  categoryName: string;
  units: number;
  net: number;
  /** Only with report.financial (REP-R3); null when some line had no cost. */
  cost?: number | null;
  margin?: number | null;
}

/** Best sellers by variant: units and money net of returns, with the margin when every line has a cost. */
export function productsReport(
  sales: readonly Sale[],
  query: ReportQuery,
  lookup: CategoryLookup,
  { sort, withCost }: { sort: ProductSort; withCost: boolean },
): ProductReportRow[] {
  const rows = new Map<string, ProductReportRow & { costCents: number; uncosted: boolean }>();
  for (const event of lineEvents(sales, query)) {
    addTo(
      rows,
      event.variantId,
      () => ({
        productId: event.productId,
        productName: event.productName,
        variantId: event.variantId,
        variantLabel: event.variantLabel,
        sku: event.sku,
        categoryName: lookup.categoryName(lookup.categoryOf(event.productId)),
        units: 0,
        net: 0,
        costCents: 0,
        uncosted: false,
      }),
      (row) => {
        row.units += event.units;
        row.net += cents(event.net);
        if (event.cost === null) row.uncosted = true;
        else row.costCents += cents(event.cost);
      },
    );
  }
  const result = [...rows.values()]
    .filter((row) => row.units !== 0 || row.net !== 0)
    .map(({ costCents, uncosted, ...row }): ProductReportRow => {
      const base = { ...row, net: fromCents(row.net) };
      if (!withCost) return base;
      return { ...base, cost: uncosted ? null : fromCents(costCents), margin: uncosted ? null : fromCents(row.net - costCents) };
    });
  const value = (row: ProductReportRow) => (sort === 'units' ? row.units : sort === 'net' ? row.net : (row.margin ?? -Infinity));
  return result.sort((a, b) => value(b) - value(a) || b.net - a.net || a.productName.localeCompare(b.productName, 'es'));
}

export interface MarginTotals {
  /** Net of the lines that have a cost. */
  net: number;
  cost: number;
  margin: number;
  /** margin ÷ net, 0–1; null without sales. */
  rate: number | null;
  /** Net of lines sold without a cost: not part of the margin. */
  uncostedNet: number;
}

export interface MarginReport {
  totals: MarginTotals;
  series: ({ period: string } & MarginTotals)[];
  byCategory: ({ categoryId: string; name: string } & MarginTotals)[];
}

/** REP-R3: gross margin = net − the costs saved in the sales. */
export function marginReport(sales: readonly Sale[], query: ReportQuery, groupBy: GroupBy, lookup: CategoryLookup): MarginReport {
  type Sums = { net: number; cost: number; uncosted: number };
  const empty = (): Sums => ({ net: 0, cost: 0, uncosted: 0 });
  const add = (sums: Sums, event: LineEvent) => {
    if (event.cost === null) sums.uncosted += cents(event.net);
    else {
      sums.net += cents(event.net);
      sums.cost += cents(event.cost);
    }
  };
  const done = (sums: Sums): MarginTotals => ({
    net: fromCents(sums.net),
    cost: fromCents(sums.cost),
    margin: fromCents(sums.net - sums.cost),
    rate: sums.net > 0 ? (sums.net - sums.cost) / sums.net : null,
    uncostedNet: fromCents(sums.uncosted),
  });
  const total = empty();
  const series = new Map(periodsBetween(query.from, query.to, groupBy).map((period) => [period, empty()]));
  const categories = new Map<string, Sums>();
  for (const event of lineEvents(sales, query)) {
    add(total, event);
    addTo(series, periodKey(event.day, groupBy), empty, (sums) => add(sums, event));
    addTo(categories, lookup.categoryOf(event.productId), empty, (sums) => add(sums, event));
  }
  return {
    totals: done(total),
    series: [...series].sort(([a], [b]) => a.localeCompare(b)).map(([period, sums]) => ({ period, ...done(sums) })),
    byCategory: [...categories]
      .map(([categoryId, sums]) => ({ categoryId, name: lookup.categoryName(categoryId), ...done(sums) }))
      .sort((a, b) => b.margin - a.margin),
  };
}

export interface CashReport {
  totals: { sessions: number; withDifference: number; surplus: number; shortage: number; net: number };
  byRegister: { branchId: string; cashRegisterName: string; sessions: number; withDifference: number; net: number }[];
  byCashier: { name: string; sessions: number; withDifference: number; surplus: number; shortage: number }[];
  /** Closings with a difference, the largest first. */
  differences: { id: string; branchId: string; cashRegisterName: string; closedAt: string; closedBy: string; difference: number; note: string | null }[];
}

/** Closings of the range (by the closing day) and how their counts went. */
export function cashReport(sessions: readonly CashSession[], query: ReportQuery): CashReport {
  const closed = sessions.filter(
    (session) =>
      session.status === 'closed' &&
      session.closedAt &&
      inRange(boliviaDate(session.closedAt), query) &&
      (!query.branchId || session.branchId === query.branchId),
  );
  const diff = (session: CashSession) => cents(session.difference ?? 0);
  const registers = new Map<string, CashReport['byRegister'][number]>();
  const cashiers = new Map<string, CashReport['byCashier'][number]>();
  for (const session of closed) {
    const value = diff(session);
    addTo(
      registers,
      session.cashRegisterId,
      () => ({ branchId: session.branchId, cashRegisterName: session.cashRegisterName, sessions: 0, withDifference: 0, net: 0 }),
      (item) => {
        item.sessions += 1;
        item.withDifference += value !== 0 ? 1 : 0;
        item.net += value;
      },
    );
    const name = session.closedBy ?? session.openedBy;
    addTo(cashiers, name, () => ({ name, sessions: 0, withDifference: 0, surplus: 0, shortage: 0 }), (item) => {
      item.sessions += 1;
      item.withDifference += value !== 0 ? 1 : 0;
      if (value > 0) item.surplus += value;
      else item.shortage -= value;
    });
  }
  const surplus = closed.reduce((sum, session) => sum + Math.max(0, diff(session)), 0);
  const shortage = closed.reduce((sum, session) => sum + Math.max(0, -diff(session)), 0);
  return {
    totals: {
      sessions: closed.length,
      withDifference: closed.filter((session) => diff(session) !== 0).length,
      surplus: fromCents(surplus),
      shortage: fromCents(shortage),
      net: fromCents(surplus - shortage),
    },
    byRegister: [...registers.values()].map((item) => ({ ...item, net: fromCents(item.net) })),
    byCashier: [...cashiers.values()]
      .map((item) => ({ ...item, surplus: fromCents(item.surplus), shortage: fromCents(item.shortage) }))
      .sort((a, b) => b.shortage - a.shortage || a.name.localeCompare(b.name, 'es')),
    differences: closed
      .filter((session) => diff(session) !== 0)
      .sort((a, b) => Math.abs(diff(b)) - Math.abs(diff(a)))
      .map((session) => ({
        id: session.id,
        branchId: session.branchId,
        cashRegisterName: session.cashRegisterName,
        closedAt: session.closedAt!,
        closedBy: session.closedBy ?? session.openedBy,
        difference: session.difference ?? 0,
        note: session.note,
      })),
  };
}

/** One variant in one branch, as the inventory value needs it. */
export interface StockValueRow {
  branchId: string;
  categoryId: string;
  categoryName: string;
  stock: number;
  unitCost: number | null;
  price: number;
}

export interface StockValue {
  units: number;
  /** Stock × cost of the variants that have one. */
  costValue: number;
  /** Stock × sale price. */
  retailValue: number;
  /** Units without a cost: not part of `costValue`. */
  uncostedUnits: number;
}

export interface InventoryReport {
  totals: StockValue;
  byBranch: ({ branchId: string } & StockValue)[];
  byCategory: ({ categoryId: string; name: string } & StockValue)[];
}

/** REP-R3: value of today's stock at cost and at price (negative stock counts as 0). */
export function inventoryReport(rows: readonly StockValueRow[]): InventoryReport {
  type Sums = { units: number; cost: number; retail: number; uncosted: number };
  const empty = (): Sums => ({ units: 0, cost: 0, retail: 0, uncosted: 0 });
  const add = (sums: Sums, row: StockValueRow) => {
    const units = Math.max(0, row.stock);
    sums.units += units;
    sums.retail += units * cents(row.price);
    if (row.unitCost === null) sums.uncosted += units;
    else sums.cost += units * cents(row.unitCost);
  };
  const done = (sums: Sums): StockValue => ({
    units: sums.units,
    costValue: fromCents(sums.cost),
    retailValue: fromCents(sums.retail),
    uncostedUnits: sums.uncosted,
  });
  const total = empty();
  const branches = new Map<string, Sums>();
  const categories = new Map<string, { name: string; sums: Sums }>();
  for (const row of rows) {
    add(total, row);
    addTo(branches, row.branchId, empty, (sums) => add(sums, row));
    addTo(categories, row.categoryId, () => ({ name: row.categoryName, sums: empty() }), (item) => add(item.sums, row));
  }
  return {
    totals: done(total),
    byBranch: [...branches].map(([branchId, sums]) => ({ branchId, ...done(sums) })),
    byCategory: [...categories]
      .map(([categoryId, item]) => ({ categoryId, name: item.name, ...done(item.sums) }))
      .sort((a, b) => b.costValue - a.costValue),
  };
}

export type AgingBucket = 'current' | 'days1to30' | 'days31to60' | 'over60';

export const AGING_BUCKETS: readonly AgingBucket[] = ['current', 'days1to30', 'days31to60', 'over60'];

export interface AgingRow extends Record<AgingBucket, number> {
  supplierId: string;
  supplierName: string;
  total: number;
}

export interface PayablesAging {
  totals: Record<AgingBucket, number> & { total: number };
  bySupplier: AgingRow[];
}

/** Days past the due date of each balance; no date or not due yet is `current`. */
export function agingBucket(dueDate: string | null, today: string): AgingBucket {
  if (!dueDate || dueDate >= today) return 'current';
  const days = Math.round((toDate(today).getTime() - toDate(dueDate).getTime()) / DAY);
  return days <= 30 ? 'days1to30' : days <= 60 ? 'days31to60' : 'over60';
}

export function payablesAging(payables: readonly Payable[], today: string): PayablesAging {
  const zero = (): Record<AgingBucket, number> => ({ current: 0, days1to30: 0, days31to60: 0, over60: 0 });
  const totals = zero();
  const bySupplier = payables.map((payable) => {
    const row = zero();
    for (const order of payable.orders) row[agingBucket(order.dueDate, today)] += cents(order.due);
    for (const bucket of AGING_BUCKETS) totals[bucket] += row[bucket];
    return {
      supplierId: payable.supplierId,
      supplierName: payable.supplierName,
      ...(Object.fromEntries(AGING_BUCKETS.map((bucket) => [bucket, fromCents(row[bucket])])) as Record<AgingBucket, number>),
      total: fromCents(AGING_BUCKETS.reduce((sum, bucket) => sum + row[bucket], 0)),
    };
  });
  return {
    totals: {
      ...(Object.fromEntries(AGING_BUCKETS.map((bucket) => [bucket, fromCents(totals[bucket])])) as Record<AgingBucket, number>),
      total: fromCents(AGING_BUCKETS.reduce((sum, bucket) => sum + totals[bucket], 0)),
    },
    bySupplier: bySupplier.sort((a, b) => b.over60 - a.over60 || b.total - a.total),
  };
}

export interface ReportsRepository {
  /** `GET /v1/reports/sales` (report.sales). */
  sales(query: ReportQuery, groupBy: GroupBy): Promise<SalesReport>;
  /** `GET /v1/reports/products`; cost and margin only with report.financial. */
  products(query: ReportQuery, sort: ProductSort): Promise<ProductReportRow[]>;
  /** `GET /v1/reports/margin` (report.financial). */
  margin(query: ReportQuery, groupBy: GroupBy): Promise<MarginReport>;
  /** `GET /v1/reports/cash` (report.sales). */
  cash(query: ReportQuery): Promise<CashReport>;
  /** `GET /v1/reports/inventory` (report.financial): today's stock. */
  inventory(branchId?: string): Promise<InventoryReport>;
  /** `GET /v1/reports/payables` (report.financial). */
  payables(): Promise<PayablesAging>;
}
