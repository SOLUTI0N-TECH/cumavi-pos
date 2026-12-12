import '../domain/team.dart';

/// The backend's permission catalog and role templates
/// (`src/team/permission-catalog.ts`), for the demo.
abstract final class TeamSeedData {
  static const List<PermissionGroup> catalog = <PermissionGroup>[
    PermissionGroup(
      module: 'business',
      permissions: <PermissionInfo>[
        PermissionInfo(
          key: 'business.update',
          description: 'Editar el perfil del negocio',
        ),
        PermissionInfo(
          key: 'business.settings',
          description: 'Cambiar los ajustes del negocio',
        ),
      ],
    ),
    PermissionGroup(
      module: 'branches',
      permissions: <PermissionInfo>[
        PermissionInfo(
          key: 'branch.manage',
          description: 'Crear y editar sucursales',
        ),
        PermissionInfo(
          key: 'cash_register.manage',
          description: 'Crear y editar cajas',
        ),
      ],
    ),
    PermissionGroup(
      module: 'team',
      permissions: <PermissionInfo>[
        PermissionInfo(key: 'member.view', description: 'Ver el equipo'),
        PermissionInfo(key: 'member.invite', description: 'Invitar miembros'),
        PermissionInfo(
          key: 'member.update',
          description: 'Cambiar rol y sucursales de miembros',
        ),
        PermissionInfo(key: 'member.remove', description: 'Quitar miembros'),
        PermissionInfo(key: 'role.manage', description: 'Crear y editar roles'),
        PermissionInfo(
          key: 'audit.view',
          description: 'Ver la actividad del negocio',
          sensitive: true,
        ),
      ],
    ),
    PermissionGroup(
      module: 'catalog',
      permissions: <PermissionInfo>[
        PermissionInfo(
          key: 'category.manage',
          description: 'Gestionar categorías',
        ),
        PermissionInfo(key: 'product.view', description: 'Ver productos'),
        PermissionInfo(key: 'product.create', description: 'Crear productos'),
        PermissionInfo(key: 'product.update', description: 'Editar productos'),
        PermissionInfo(
          key: 'product.archive',
          description: 'Archivar productos',
        ),
        PermissionInfo(
          key: 'product.view_cost',
          description: 'Ver costos y márgenes',
          sensitive: true,
        ),
        PermissionInfo(
          key: 'product.branch_price',
          description: 'Definir precios por sucursal',
        ),
      ],
    ),
    PermissionGroup(
      module: 'inventory',
      permissions: <PermissionInfo>[
        PermissionInfo(
          key: 'stock.view_all_branches',
          description: 'Ver el stock de todas las sucursales',
        ),
        PermissionInfo(
          key: 'stock.receive',
          description: 'Registrar ingresos de mercadería',
        ),
        PermissionInfo(
          key: 'stock.adjust',
          description: 'Ajustar stock',
          sensitive: true,
        ),
        PermissionInfo(
          key: 'stock.transfer_send',
          description: 'Enviar transferencias',
        ),
        PermissionInfo(
          key: 'stock.transfer_receive',
          description: 'Recibir transferencias',
        ),
        PermissionInfo(
          key: 'stock.movements_view',
          description: 'Ver movimientos de stock',
        ),
      ],
    ),
    PermissionGroup(
      module: 'payments',
      permissions: <PermissionInfo>[
        PermissionInfo(
          key: 'payment_method.manage',
          description: 'Gestionar métodos de pago',
        ),
      ],
    ),
    PermissionGroup(
      module: 'cash',
      permissions: <PermissionInfo>[
        PermissionInfo(key: 'cash.open', description: 'Abrir caja'),
        PermissionInfo(key: 'cash.close', description: 'Cerrar caja'),
        PermissionInfo(
          key: 'cash.movement',
          description: 'Registrar entradas y salidas de efectivo',
        ),
        PermissionInfo(
          key: 'cash.view_expected',
          description: 'Ver el efectivo esperado antes de contar',
        ),
        PermissionInfo(
          key: 'cash.view_all_sessions',
          description: 'Ver todas las sesiones de caja',
        ),
      ],
    ),
    PermissionGroup(
      module: 'sales',
      permissions: <PermissionInfo>[
        PermissionInfo(key: 'sale.create', description: 'Vender'),
        PermissionInfo(key: 'sale.discount', description: 'Aplicar descuentos'),
        PermissionInfo(key: 'sale.view_own', description: 'Ver mis ventas'),
        PermissionInfo(
          key: 'sale.view_all',
          description: 'Ver todas las ventas',
        ),
        PermissionInfo(
          key: 'sale.cancel',
          description: 'Anular ventas',
          sensitive: true,
        ),
        PermissionInfo(
          key: 'sale.return',
          description: 'Registrar devoluciones',
          sensitive: true,
        ),
      ],
    ),
    PermissionGroup(
      module: 'ecommerce',
      permissions: <PermissionInfo>[
        PermissionInfo(
          key: 'store.settings',
          description: 'Configurar la tienda en línea',
        ),
        PermissionInfo(key: 'order.view', description: 'Ver pedidos'),
        PermissionInfo(
          key: 'order.manage',
          description: 'Cambiar el estado de pedidos',
        ),
        PermissionInfo(key: 'order.convert', description: 'Cobrar pedidos'),
      ],
    ),
  ];

  static Set<String> get _all => <String>{
    for (final PermissionGroup group in catalog)
      for (final PermissionInfo permission in group.permissions) permission.key,
  };

  static List<TeamRole> get roles => <TeamRole>[
    TeamRole(
      id: 'role-admin',
      name: 'Administrador',
      description: 'Todo el negocio y todas las sucursales',
      templateKey: 'admin',
      isSystem: true,
      permissions: _all,
    ),
    const TeamRole(
      id: 'role-branch-manager',
      name: 'Encargado de sucursal',
      description: 'Opera y administra sus sucursales',
      templateKey: 'branch_manager',
      isSystem: true,
      permissions: <String>{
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
        'order.view',
        'order.manage',
        'order.convert',
      },
    ),
    const TeamRole(
      id: 'role-cashier',
      name: 'Cajero / Vendedor',
      description: 'Vende y cobra; cierre de caja ciego',
      templateKey: 'cashier',
      isSystem: true,
      permissions: <String>{
        'product.view',
        'cash.open',
        'cash.close',
        'cash.movement',
        'sale.create',
        'sale.discount',
        'sale.view_own',
        'order.view',
        'order.manage',
        'order.convert',
      },
    ),
    const TeamRole(
      id: 'role-stock',
      name: 'Almacén',
      description: 'Productos, stock y transferencias',
      templateKey: 'stock',
      isSystem: true,
      permissions: <String>{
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
      },
    ),
  ];
}
