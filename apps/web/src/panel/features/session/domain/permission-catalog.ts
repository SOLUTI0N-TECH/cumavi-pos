/**
 * Permission keys and their scope, as in docs/modulos/roles.md §6. A
 * branch-scoped permission only counts in the branches the member may use
 * (ROL-R2). The backend enforces them; the panel only hides what is not allowed.
 */
export const PERMISSION_SCOPES = {
  'business.update': 'business',
  'business.settings': 'business',
  'branch.manage': 'business',
  'cash_register.manage': 'branch',
  'member.view': 'business',
  'member.invite': 'business',
  'member.update': 'business',
  'member.remove': 'business',
  'role.manage': 'business',
  /** Proposed in BN6: read the audit log. */
  'audit.view': 'business',
  'category.manage': 'business',
  'product.view': 'business',
  'product.create': 'business',
  'product.update': 'business',
  'product.archive': 'business',
  'product.view_cost': 'business',
  'product.branch_price': 'branch',
  'stock.view_all_branches': 'business',
  'stock.receive': 'branch',
  'stock.adjust': 'branch',
  'stock.transfer_send': 'branch',
  'stock.transfer_receive': 'branch',
  'stock.movements_view': 'branch',
  'stock.count': 'branch',
  'stock.count_apply': 'branch',
  'payment_method.manage': 'business',
  'cash.open': 'branch',
  'cash.close': 'branch',
  'cash.movement': 'branch',
  'cash.view_expected': 'branch',
  'cash.view_all_sessions': 'branch',
  'sale.create': 'branch',
  'sale.discount': 'branch',
  'sale.view_own': 'branch',
  'sale.view_all': 'branch',
  'sale.cancel': 'branch',
  'sale.return': 'branch',
  'customer.view': 'business',
  'customer.manage': 'business',
  'supplier.manage': 'business',
  'purchase.view': 'business',
  'purchase.create': 'business',
  'purchase.confirm': 'business',
  'purchase.receive': 'branch',
  'purchase.pay': 'business',
  'purchase.cancel': 'business',
  'store.settings': 'business',
  'order.view': 'branch',
  'order.manage': 'branch',
  'order.convert': 'branch',
  'report.sales': 'business',
  'report.financial': 'business',
} as const satisfies Record<string, 'business' | 'branch'>;

export type Permission = keyof typeof PERMISSION_SCOPES;

export const ALL_PERMISSIONS = Object.keys(PERMISSION_SCOPES) as Permission[];

export function isBranchScoped(permission: Permission): boolean {
  return PERMISSION_SCOPES[permission] === 'branch';
}

/** Groups of the roles matrix, in the order of docs/modulos/roles.md §6. */
export const PERMISSION_MODULES = [
  'business',
  'branches',
  'team',
  'categories',
  'products',
  'inventory',
  'paymentMethods',
  'cash',
  'sales',
  'customers',
  'purchases',
  'ecommerce',
  'reports',
] as const;

export type PermissionModule = (typeof PERMISSION_MODULES)[number];

const MODULE_BY_PREFIX: Record<string, PermissionModule> = {
  business: 'business',
  branch: 'branches',
  cash_register: 'branches',
  member: 'team',
  role: 'team',
  audit: 'team',
  category: 'categories',
  product: 'products',
  stock: 'inventory',
  payment_method: 'paymentMethods',
  cash: 'cash',
  sale: 'sales',
  customer: 'customers',
  supplier: 'purchases',
  purchase: 'purchases',
  store: 'ecommerce',
  order: 'ecommerce',
  report: 'reports',
};

export function moduleOf(permission: Permission): PermissionModule {
  return MODULE_BY_PREFIX[permission.split('.')[0]!]!;
}

/** Marked * in roles.md: every use goes to the audit log. */
export const SENSITIVE_PERMISSIONS: ReadonlySet<Permission> = new Set<Permission>([
  'product.view_cost',
  'stock.adjust',
  'stock.count_apply',
  'sale.cancel',
  'sale.return',
  'report.financial',
]);
