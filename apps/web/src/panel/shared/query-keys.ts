/**
 * TanStack Query keys of the panel, all under the business id, so a change in
 * one business never refreshes another and leaving a business drops its cache.
 */
export const panelKeys = {
  business: (businessId: string) => ['panel', businessId] as const,
  profile: (businessId: string) => ['panel', businessId, 'profile'] as const,
  settings: (businessId: string) => ['panel', businessId, 'settings'] as const,
  branches: (businessId: string) => ['panel', businessId, 'branches'] as const,
  branch: (businessId: string, branchId: string) => ['panel', businessId, 'branches', branchId] as const,
  roles: (businessId: string) => ['panel', businessId, 'roles'] as const,
  categories: (businessId: string) => ['panel', businessId, 'categories'] as const,
  /** Everything about products; stock and prices depend on the branch, so it goes in the key. */
  products: (businessId: string) => ['panel', businessId, 'products'] as const,
  productList: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'products', 'list', branchId, query] as const,
  product: (businessId: string, branchId: string | null, productId: string) =>
    ['panel', businessId, 'products', 'detail', branchId, productId] as const,
  branchPrices: (businessId: string, productId: string) =>
    ['panel', businessId, 'products', 'branch-prices', productId] as const,
  /** Stock, movements and transfers; any stock change refreshes all of it (and products). */
  inventory: (businessId: string) => ['panel', businessId, 'inventory'] as const,
  stock: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'inventory', 'stock', branchId, query] as const,
  movements: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'inventory', 'movements', branchId, query] as const,
  transfers: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'inventory', 'transfers', branchId, query] as const,
  transfer: (businessId: string, transferId: string) =>
    ['panel', businessId, 'inventory', 'transfer', transferId] as const,
  paymentMethods: (businessId: string) => ['panel', businessId, 'payment-methods'] as const,
  /** Cash sessions per branch: open ones refresh on their own, history and detail on demand. */
  cash: (businessId: string) => ['panel', businessId, 'cash'] as const,
  openSessions: (businessId: string, branchId: string) => ['panel', businessId, 'cash', 'open', branchId] as const,
  cashSessions: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'cash', 'sessions', branchId, query] as const,
  cashSession: (businessId: string, sessionId: string) => ['panel', businessId, 'cash', 'session', sessionId] as const,
  /** Sales of a branch; a void also changes the cash summaries. */
  sales: (businessId: string) => ['panel', businessId, 'sales'] as const,
  saleList: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'sales', 'list', branchId, query] as const,
  sale: (businessId: string, saleId: string) => ['panel', businessId, 'sales', 'detail', saleId] as const,
  salesSummary: (businessId: string, branchId: string | null, range: object) =>
    ['panel', businessId, 'sales', 'summary', branchId, range] as const,
  returns: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'sales', 'returns', branchId, query] as const,
  /** Customers belong to the business; their totals change with sales. */
  customers: (businessId: string) => ['panel', businessId, 'customers'] as const,
  customerList: (businessId: string, query: object) => ['panel', businessId, 'customers', 'list', query] as const,
  customer: (businessId: string, customerId: string) => ['panel', businessId, 'customers', 'detail', customerId] as const,
  /** Online orders of a branch; the board refreshes on its own. */
  orders: (businessId: string) => ['panel', businessId, 'orders'] as const,
  orderList: (businessId: string, branchId: string | null, query: object) =>
    ['panel', businessId, 'orders', 'list', branchId, query] as const,
  order: (businessId: string, orderId: string) => ['panel', businessId, 'orders', 'detail', orderId] as const,
  onlineStore: (businessId: string) => ['panel', businessId, 'online-store'] as const,
  /** Team of the business: members and invitations change together with roles. */
  team: (businessId: string) => ['panel', businessId, 'team'] as const,
  members: (businessId: string) => ['panel', businessId, 'team', 'members'] as const,
  invitations: (businessId: string) => ['panel', businessId, 'team', 'invitations'] as const,
  audit: (businessId: string, query: object) => ['panel', businessId, 'audit', query] as const,
  /** Suppliers, orders and payables change together: a receipt or a payment refreshes all of it. */
  purchases: (businessId: string) => ['panel', businessId, 'purchases'] as const,
  suppliers: (businessId: string, includeInactive: boolean) =>
    ['panel', businessId, 'purchases', 'suppliers', includeInactive] as const,
  purchaseList: (businessId: string, query: object) => ['panel', businessId, 'purchases', 'list', query] as const,
  purchase: (businessId: string, orderId: string) => ['panel', businessId, 'purchases', 'detail', orderId] as const,
  payables: (businessId: string) => ['panel', businessId, 'purchases', 'payables'] as const,
  /** Reports read everything else; they refresh on their own when reopened. */
  report: (businessId: string, kind: string, query: object) => ['panel', businessId, 'reports', kind, query] as const,
  /** Inventory counts of a branch, under inventory so a stock change refreshes them. */
  counts: (businessId: string, branchId: string | null) => ['panel', businessId, 'inventory', 'counts', branchId] as const,
  count: (businessId: string, countId: string) => ['panel', businessId, 'inventory', 'count', countId] as const,
  /** The status for every member's banner, and the owner's full view below it. */
  subscription: (businessId: string) => ['panel', businessId, 'subscription'] as const,
  subscriptionDetail: (businessId: string) => ['panel', businessId, 'subscription', 'detail'] as const,
};
