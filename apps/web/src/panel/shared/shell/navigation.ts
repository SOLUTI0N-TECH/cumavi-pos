import type { Membership } from '@cumavi-pos/api-client';
import {
  Boxes,
  ChartColumn,
  ClipboardList,
  House,
  type LucideIcon,
  Package,
  Receipt,
  Settings,
  Store,
  Truck,
  Users,
  Wallet,
} from 'lucide-react';

import type { Permission } from '@/panel/features/session/domain/permission-catalog';
import { canAny } from '@/panel/features/session/domain/permissions';

export type NavGroup = 'operation' | 'catalog' | 'management' | 'settings';

export type NavKey =
  | 'home'
  | 'orders'
  | 'sales'
  | 'cash'
  | 'products'
  | 'inventory'
  | 'purchases'
  | 'customers'
  | 'reports'
  | 'onlineStore'
  | 'settings';

export interface NavSection {
  key: NavKey;
  group: NavGroup;
  /** Path below `/panel/<slug>/`; empty for Inicio. */
  path: string;
  icon: LucideIcon;
  /** Shown with any of these permissions; empty means every member. */
  anyOf: readonly Permission[];
  /** Panel phase that builds it (docs/paneles/README.md §10). */
  phase: string;
  /** Built and reachable. Planned sections stay out of the menu. */
  ready: boolean;
}

export const NAV_GROUPS: readonly NavGroup[] = ['operation', 'catalog', 'management', 'settings'];

/** Menu of the business panel, as mapped in docs/paneles/panel-negocio.md §4. */
export const NAV_SECTIONS: readonly NavSection[] = [
  { key: 'home', group: 'operation', path: '', icon: House, anyOf: [], phase: 'P0', ready: true },
  { key: 'orders', group: 'operation', path: 'pedidos', icon: ClipboardList, anyOf: ['order.view'], phase: 'N7', ready: true },
  { key: 'sales', group: 'operation', path: 'ventas', icon: Receipt, anyOf: ['sale.view_own', 'sale.view_all'], phase: 'N5', ready: true },
  { key: 'cash', group: 'operation', path: 'caja', icon: Wallet, anyOf: ['cash.view_all_sessions'], phase: 'N4', ready: true },
  { key: 'products', group: 'catalog', path: 'productos', icon: Package, anyOf: ['product.view'], phase: 'N2', ready: true },
  {
    key: 'inventory',
    group: 'catalog',
    path: 'inventario',
    icon: Boxes,
    anyOf: ['stock.movements_view', 'stock.receive', 'stock.adjust', 'stock.view_all_branches'],
    phase: 'N3',
    ready: true,
  },
  { key: 'purchases', group: 'management', path: 'compras', icon: Truck, anyOf: ['purchase.view'], phase: 'N9', ready: false },
  { key: 'customers', group: 'management', path: 'clientes', icon: Users, anyOf: ['customer.view'], phase: 'N6', ready: true },
  { key: 'reports', group: 'management', path: 'reportes', icon: ChartColumn, anyOf: ['report.sales', 'report.financial'], phase: 'N10', ready: false },
  { key: 'onlineStore', group: 'settings', path: 'tienda-en-linea', icon: Store, anyOf: ['store.settings'], phase: 'N7', ready: true },
  {
    key: 'settings',
    group: 'settings',
    path: 'configuracion',
    icon: Settings,
    anyOf: [
      'business.update',
      'business.settings',
      'branch.manage',
      'cash_register.manage',
      'payment_method.manage',
      'member.view',
      'role.manage',
      'audit.view',
    ],
    phase: 'N1',
    ready: true,
  },
];

/** Sections the member may see in the active branch; planned ones only on request. */
export function sectionsFor(
  membership: Membership,
  branchId: string | null | undefined,
  { includePlanned = false }: { includePlanned?: boolean } = {},
): NavSection[] {
  return NAV_SECTIONS.filter(
    (section) => (includePlanned || section.ready) && canAny(membership, section.anyOf, branchId),
  );
}

export function sectionHref(slug: string, section: Pick<NavSection, 'path'>): string {
  return `/panel/${slug}/${section.path ? `${section.path}/` : ''}`;
}
