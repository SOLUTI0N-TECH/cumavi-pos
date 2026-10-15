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
