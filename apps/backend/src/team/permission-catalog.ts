/**
 * Catálogo global de permisos `recurso.acción` (docs/modulos/roles.md §5).
 * Se sincroniza con la tabla `permissions` al arrancar la app y con
 * `npm run seed PermissionSeeder`. Agregar aquí cada permiso nuevo.
 *
 * scope: `business` vale en todo el negocio; `branch` solo en las sucursales
 * permitidas al miembro. sensitive: se audita.
 */
export interface PermissionDefinition {
  key: string;
  module: string;
  scope: 'business' | 'branch';
  description: string;
  sensitive?: boolean;
}

const p = (
  key: string,
  module: string,
  scope: 'business' | 'branch',
  description: string,
  sensitive = false,
): PermissionDefinition => ({ key, module, scope, description, sensitive });

export const PERMISSION_CATALOG: PermissionDefinition[] = [
  // Negocio
  p('business.update', 'business', 'business', 'Editar el perfil del negocio'),
  p(
    'business.settings',
    'business',
    'business',
    'Cambiar los ajustes del negocio',
  ),
  // Sucursales
  p('branch.manage', 'branches', 'business', 'Crear y editar sucursales'),
  p('cash_register.manage', 'branches', 'branch', 'Crear y editar cajas'),
  // Equipo
  p('member.view', 'team', 'business', 'Ver el equipo'),
  p('member.invite', 'team', 'business', 'Invitar miembros'),
  p(
    'member.update',
    'team',
    'business',
    'Cambiar rol y sucursales de miembros',
  ),
  p('member.remove', 'team', 'business', 'Quitar miembros'),
  p('role.manage', 'team', 'business', 'Crear y editar roles'),
  p('audit.view', 'team', 'business', 'Ver la actividad del negocio', true),
  // Categorías
  p('category.manage', 'catalog', 'business', 'Gestionar categorías'),
  // Productos
  p('product.view', 'catalog', 'business', 'Ver productos'),
  p('product.create', 'catalog', 'business', 'Crear productos'),
  p('product.update', 'catalog', 'business', 'Editar productos'),
  p('product.archive', 'catalog', 'business', 'Archivar productos'),
  p('product.view_cost', 'catalog', 'business', 'Ver costos y márgenes', true),
  p(
    'product.branch_price',
    'catalog',
    'branch',
    'Definir precios por sucursal',
  ),
  // Inventario
  p(
    'stock.view_all_branches',
    'inventory',
    'business',
    'Ver el stock de todas las sucursales',
  ),
  p('stock.receive', 'inventory', 'branch', 'Registrar ingresos de mercadería'),
  p('stock.adjust', 'inventory', 'branch', 'Ajustar stock', true),
  p('stock.transfer_send', 'inventory', 'branch', 'Enviar transferencias'),
  p('stock.transfer_receive', 'inventory', 'branch', 'Recibir transferencias'),
  p('stock.movements_view', 'inventory', 'branch', 'Ver movimientos de stock'),
  p('stock.count', 'inventory', 'branch', 'Hacer conteos de inventario'),
  p(
    'stock.count_apply',
    'inventory',
    'branch',
    'Aplicar conteos de inventario',
    true,
  ),
  // Métodos de pago
  p(
    'payment_method.manage',
    'payments',
    'business',
    'Gestionar métodos de pago',
  ),
  // Caja
  p('cash.open', 'cash', 'branch', 'Abrir caja'),
  p('cash.close', 'cash', 'branch', 'Cerrar caja'),
  p(
    'cash.movement',
    'cash',
    'branch',
    'Registrar entradas y salidas de efectivo',
  ),
  p(
    'cash.view_expected',
    'cash',
    'branch',
    'Ver el efectivo esperado antes de contar',
  ),
  p(
    'cash.view_all_sessions',
    'cash',
    'branch',
    'Ver todas las sesiones de caja',
  ),
  // Ventas
  p('sale.create', 'sales', 'branch', 'Vender'),
  p('sale.discount', 'sales', 'branch', 'Aplicar descuentos'),
  p('sale.view_own', 'sales', 'branch', 'Ver mis ventas'),
  p('sale.view_all', 'sales', 'branch', 'Ver todas las ventas'),
  p('sale.cancel', 'sales', 'branch', 'Anular ventas', true),
  p('sale.return', 'sales', 'branch', 'Registrar devoluciones', true),
  // Clientes
  p('customer.view', 'customers', 'business', 'Ver clientes'),
  p('customer.manage', 'customers', 'business', 'Crear y editar clientes'),
  // Compras
  p('supplier.manage', 'purchases', 'business', 'Gestionar proveedores'),
  p('purchase.view', 'purchases', 'business', 'Ver compras'),
  p('purchase.create', 'purchases', 'business', 'Crear órdenes de compra'),
  p('purchase.confirm', 'purchases', 'business', 'Confirmar órdenes de compra'),
  p('purchase.receive', 'purchases', 'branch', 'Recibir mercadería de compras'),
  p('purchase.pay', 'purchases', 'business', 'Registrar pagos a proveedores'),
  p('purchase.cancel', 'purchases', 'business', 'Cancelar órdenes de compra'),
  // Ecommerce
  p('store.settings', 'ecommerce', 'business', 'Configurar la tienda en línea'),
  p('order.view', 'ecommerce', 'branch', 'Ver pedidos'),
  p('order.manage', 'ecommerce', 'branch', 'Cambiar el estado de pedidos'),
  p('order.convert', 'ecommerce', 'branch', 'Cobrar pedidos'),
  // Reportes
  p('report.sales', 'reports', 'business', 'Ver reportes de ventas'),
  p(
    'report.financial',
    'reports',
    'business',
    'Ver reportes de costos y márgenes',
    true,
  ),
];

export const ALL_PERMISSION_KEYS = PERMISSION_CATALOG.map((perm) => perm.key);

/** Plantillas de rol copiadas a cada negocio nuevo (roles.md §6). */
export interface RoleTemplate {
  key: 'admin' | 'branch_manager' | 'cashier' | 'stock';
  name: string;
  description: string;
  allBranches: boolean;
  permissions: string[];
}

export const ROLE_TEMPLATES: RoleTemplate[] = [
  {
    key: 'admin',
    name: 'Administrador',
    description: 'Todo el negocio y todas las sucursales',
    allBranches: true,
    permissions: ALL_PERMISSION_KEYS,
  },
  {
    key: 'branch_manager',
    name: 'Encargado de sucursal',
    description: 'Opera y administra sus sucursales',
    allBranches: false,
    permissions: [
      'member.view',
      'cash_register.manage',
      'category.manage',
      'product.view',
      'product.create',
      'product.update',
      'product.view_cost',
      'product.branch_price',
      'stock.view_all_branches',
      'stock.receive',
      'stock.adjust',
      'stock.transfer_send',
      'stock.transfer_receive',
      'stock.movements_view',
      'stock.count',
      'stock.count_apply',
      'cash.open',
      'cash.close',
      'cash.movement',
      'cash.view_expected',
      'cash.view_all_sessions',
      'sale.create',
      'sale.discount',
      'sale.view_own',
      'sale.view_all',
      'sale.cancel',
      'sale.return',
      'customer.view',
      'customer.manage',
      'supplier.manage',
      'purchase.view',
      'purchase.create',
      'purchase.receive',
      'order.view',
      'order.manage',
      'order.convert',
      'report.sales',
    ],
  },
  {
    key: 'cashier',
    name: 'Cajero / Vendedor',
    description: 'Vende y cobra; cierre de caja ciego',
    allBranches: false,
    permissions: [
      'product.view',
      'cash.open',
      'cash.close',
      'cash.movement',
      'sale.create',
      'sale.discount',
      'sale.view_own',
      'customer.view',
      'customer.manage',
      'order.view',
      'order.manage',
      'order.convert',
    ],
  },
  {
    key: 'stock',
    name: 'Almacén',
    description: 'Productos, stock, transferencias y recepción de compras',
    allBranches: false,
    permissions: [
      'category.manage',
      'product.view',
      'product.create',
      'product.update',
      'stock.view_all_branches',
      'stock.receive',
      'stock.adjust',
      'stock.transfer_send',
      'stock.transfer_receive',
      'stock.movements_view',
      'stock.count',
      'supplier.manage',
      'purchase.view',
      'purchase.receive',
    ],
  },
];
