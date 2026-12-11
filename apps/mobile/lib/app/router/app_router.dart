import 'dart:async';

import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:go_router/go_router.dart';

import '../../core/domain/payment_method.dart';
import '../../core/error/failure.dart';
import '../../core/l10n/l10n.dart';
import '../../core/services/external_launcher.dart';
import '../../core/usecases/use_case.dart';
import '../../core/utils/result.dart';
import '../../features/account/presentation/cubit/business_settings_cubit.dart';
import '../../features/account/presentation/cubit/sign_out_cubit.dart';
import '../../features/account/presentation/screens/business_settings_screen.dart';
import '../../features/account/presentation/screens/more_screen.dart';
import '../../features/activity/presentation/activity_cubit.dart';
import '../../features/activity/presentation/activity_screen.dart';
import '../../features/auth/domain/entities/session_info.dart';
import '../../features/auth/domain/repositories/session_repository.dart';
import '../../features/auth/domain/usecases/context_usecases.dart';
import '../../features/auth/domain/usecases/sign_out.dart';
import '../../features/auth/presentation/cubit/change_password_cubit.dart';
import '../../features/auth/presentation/cubit/context_selector_cubit.dart';
import '../../features/auth/presentation/cubit/registration_cubit.dart';
import '../../features/auth/presentation/cubit/session_cubit.dart';
import '../../features/auth/presentation/cubit/sign_in_cubit.dart';
import '../../features/auth/presentation/screens/business_profile_screen.dart';
import '../../features/auth/presentation/screens/business_ready_screen.dart';
import '../../features/auth/presentation/screens/change_password_screen.dart';
import '../../features/auth/presentation/screens/context_selector_screen.dart';
import '../../features/auth/presentation/screens/register_account_screen.dart';
import '../../features/auth/presentation/screens/sales_setup_screen.dart';
import '../../features/auth/presentation/screens/sign_in_screen.dart';
import '../../features/business_rules/presentation/business_rules_cubit.dart';
import '../../features/business_rules/presentation/business_rules_screen.dart';
import '../../features/cash_register/domain/entities/cash_session.dart';
import '../../features/cash_register/presentation/cubit/cash_close_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_movements_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_register_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_register_state.dart';
import '../../features/cash_register/presentation/cubit/cash_registers_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_sessions_cubit.dart';
import '../../features/cash_register/presentation/screens/cash_movements_screen.dart';
import '../../features/cash_register/presentation/screens/cash_registers_screen.dart';
import '../../features/cash_register/presentation/screens/cash_sessions_screen.dart';
import '../../features/cash_register/presentation/screens/close_cash_session_screen.dart';
import '../../features/catalog/data/datasources/catalog_seed_data.dart';
import '../../features/catalog/domain/entities/product.dart';
import '../../features/catalog/domain/entities/stock_level.dart';
import '../../features/catalog/presentation/cubit/catalog_cubit.dart';
import '../../features/catalog/presentation/cubit/categories_cubit.dart';
import '../../features/catalog/presentation/cubit/product_detail_cubit.dart';
import '../../features/catalog/presentation/cubit/product_form_cubit.dart';
import '../../features/catalog/presentation/scanner/barcode_camera.dart';
import '../../features/catalog/presentation/scanner/scanner_screen.dart';
import '../../features/catalog/presentation/screens/background_removal_screen.dart';
import '../../features/catalog/presentation/screens/categories_screen.dart';
import '../../features/catalog/presentation/screens/inventory_screen.dart';
import '../../features/catalog/presentation/screens/product_detail_screen.dart';
import '../../features/catalog/presentation/screens/product_form_screen.dart';
import '../../features/catalog/presentation/widgets/min_stock_sheet.dart';
import '../../features/customers/domain/customers.dart';
import '../../features/customers/presentation/customer_detail_cubit.dart';
import '../../features/customers/presentation/customer_detail_screen.dart';
import '../../features/customers/presentation/customer_form_screen.dart';
import '../../features/customers/presentation/customers_cubit.dart';
import '../../features/customers/presentation/customers_screen.dart';
import '../../features/dashboard/presentation/cubit/dashboard_cubit.dart';
import '../../features/dashboard/presentation/screens/dashboard_screen.dart';
import '../../features/inventory/domain/stock_alerts.dart';
import '../../features/inventory/presentation/cubit/adjust_stock_cubit.dart';
import '../../features/inventory/presentation/cubit/receive_stock_cubit.dart';
import '../../features/inventory/presentation/cubit/reorder_cubit.dart';
import '../../features/inventory/presentation/cubit/stock_movements_cubit.dart';
import '../../features/inventory/presentation/screens/adjust_stock_screen.dart';
import '../../features/inventory/presentation/screens/receive_stock_screen.dart';
import '../../features/inventory/presentation/screens/reorder_screen.dart';
import '../../features/inventory/presentation/screens/stock_movements_screen.dart';
import '../../features/notifications/domain/notifications.dart';
import '../../features/notifications/presentation/notifications_cubit.dart';
import '../../features/notifications/presentation/notifications_screen.dart';
import '../../features/online_store/domain/services/store_poster_service.dart';
import '../../features/online_store/presentation/cubit/online_store_cubit.dart';
import '../../features/online_store/presentation/screens/online_store_screen.dart';
import '../../features/online_store/presentation/screens/store_poster_screen.dart';
import '../../features/orders/domain/entities/order.dart';
import '../../features/orders/domain/usecases/order_usecases.dart';
import '../../features/orders/presentation/cubit/import_order_cubit.dart';
import '../../features/orders/presentation/cubit/order_detail_cubit.dart';
import '../../features/orders/presentation/cubit/orders_badge_cubit.dart';
import '../../features/orders/presentation/cubit/orders_inbox_cubit.dart';
import '../../features/orders/presentation/screens/import_order_screen.dart';
import '../../features/orders/presentation/screens/order_detail_screen.dart';
import '../../features/orders/presentation/screens/orders_inbox_screen.dart';
import '../../features/payment_methods/domain/usecases/payment_method_usecases.dart';
import '../../features/payment_methods/presentation/cubit/payment_methods_cubit.dart';
import '../../features/payment_methods/presentation/screens/payment_methods_screen.dart';
import '../../features/purchases/domain/purchase_orders.dart';
import '../../features/purchases/domain/suppliers.dart';
import '../../features/purchases/presentation/payables_cubit.dart';
import '../../features/purchases/presentation/purchase_detail_cubit.dart';
import '../../features/purchases/presentation/purchase_detail_screen.dart';
import '../../features/purchases/presentation/purchase_form_cubit.dart';
import '../../features/purchases/presentation/purchase_form_screen.dart';
import '../../features/purchases/presentation/purchase_orders_cubit.dart';
import '../../features/purchases/presentation/purchases_screen.dart';
import '../../features/purchases/presentation/receive_purchase_screen.dart';
import '../../features/purchases/presentation/supplier_form_screen.dart';
import '../../features/purchases/presentation/suppliers_cubit.dart';
import '../../features/purchases/presentation/suppliers_screen.dart';
import '../../features/quick_switch/domain/quick_switch.dart';
import '../../features/quick_switch/presentation/device_lock.dart';
import '../../features/quick_switch/presentation/quick_switch_cubit.dart';
import '../../features/quick_switch/presentation/quick_switch_view.dart';
import '../../features/quick_switch/presentation/set_pin_screen.dart';
import '../../features/sales/domain/entities/receipt.dart';
import '../../features/sales/domain/entities/sale.dart';
import '../../features/sales/domain/usecases/get_sales.dart';
import '../../features/sales/presentation/cubit/cart_cubit.dart';
import '../../features/sales/presentation/cubit/checkout_cubit.dart';
import '../../features/sales/presentation/cubit/print_receipt_cubit.dart';
import '../../features/sales/presentation/cubit/return_sale_cubit.dart';
import '../../features/sales/presentation/cubit/sale_detail_cubit.dart';
import '../../features/sales/presentation/cubit/sales_history_cubit.dart';
import '../../features/sales/presentation/cubit/share_receipt_cubit.dart';
import '../../features/sales/presentation/screens/checkout_screen.dart';
import '../../features/sales/presentation/screens/product_search_screen.dart';
import '../../features/sales/presentation/screens/receipt_screen.dart';
import '../../features/sales/presentation/screens/return_sale_screen.dart';
import '../../features/sales/presentation/screens/sale_completed_screen.dart';
import '../../features/sales/presentation/screens/sale_detail_screen.dart';
import '../../features/sales/presentation/screens/sales_history_screen.dart';
import '../../features/sales/presentation/screens/sales_tab_screen.dart';
import '../../features/shell/presentation/screens/main_shell_screen.dart';
import '../../features/team/presentation/team_cubit.dart';
import '../../features/team/presentation/team_screen.dart';
import '../../features/transfers/domain/entities/stock_transfer.dart';
import '../../features/transfers/presentation/cubit/transfer_detail_cubit.dart';
import '../../features/transfers/presentation/cubit/transfer_form_cubit.dart';
import '../../features/transfers/presentation/cubit/transfers_cubit.dart';
import '../../features/transfers/presentation/screens/transfer_detail_screen.dart';
import '../../features/transfers/presentation/screens/transfer_form_screen.dart';
import '../../features/transfers/presentation/screens/transfers_screen.dart';
import '../di/dependency_injection.dart';
import 'app_routes.dart';
import 'session_redirect.dart';

/// Builds the app router.
///
/// Screen-scoped cubits are created by the route that owns the screen; flows
/// spanning several screens (registration, product form) get a [ShellRoute]
/// so one cubit serves every step.
GoRouter createAppRouter({SessionRedirect? redirect}) {
  final SessionRedirect guard =
      redirect ?? SessionRedirect(injector<SessionRepository>());
  return GoRouter(
    initialLocation: guard.initialLocation,
    refreshListenable: guard,
    redirect: (BuildContext context, GoRouterState state) =>
        guard.redirect(state.matchedLocation),
    routes: <RouteBase>[
      GoRoute(
        path: AppRoutes.signIn,
        builder: (BuildContext context, GoRouterState state) {
          return BlocProvider<SignInCubit>(
            create: (_) => injector<SignInCubit>(),
            child: SignInScreen(
              onSignedIn: () async {
                // Whoever signs in with their password owns the phone now.
                await injector<DeviceLock>().unlock();
                if (context.mounted) context.go(guard.landing());
              },
              onCreateAccount: () => context.go(AppRoutes.register),
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.selectContext,
        builder: (BuildContext context, GoRouterState state) {
          final bool pushed = context.canPop();
          return BlocProvider<ContextSelectorCubit>(
            create: (_) => injector<ContextSelectorCubit>()..load(),
            child: ContextSelectorScreen(
              onBack: pushed ? () => context.pop() : null,
              onDone: () async {
                // Cart, cash and figures belong to the previous branch.
                context.read<CartCubit>().clear();
                unawaited(context.read<BusinessRulesCubit>().load());
                await context.read<CashRegisterCubit>().load();
                if (!context.mounted) return;
                await context.read<DashboardCubit>().load();
                if (context.mounted) context.go(AppRoutes.home);
              },
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.lock,
        builder: (BuildContext context, GoRouterState state) {
          return BlocProvider<QuickSwitchCubit>(
            create: (_) => injector<QuickSwitchCubit>()..load(),
            child: LockScreen(
              onSwitched: (PinUser user) =>
                  unawaited(_afterUserSwitch(context, user)),
              onSignInWithEmail: () => unawaited(_signInWithEmail(context)),
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.changePassword,
        builder: (BuildContext context, GoRouterState state) {
          return BlocProvider<ChangePasswordCubit>(
            create: (_) => injector<ChangePasswordCubit>(),
            child: ChangePasswordScreen(
              onChanged: () => context.go(guard.landing()),
            ),
          );
        },
      ),
      _registrationFlow(),
      _mainShell(),
      ..._salesRoutes(),
      ..._accountRoutes(),
      GoRoute(
        path: AppRoutes.productDetail,
        builder: (BuildContext context, GoRouterState state) {
          final String productId = state.pathParameters['id']!;
          return BlocProvider<ProductDetailCubit>(
            create: (_) =>
                injector<ProductDetailCubit>(param1: productId)..load(),
            child: Builder(
              builder: (BuildContext innerContext) => ProductDetailScreen(
                onBack: () => innerContext.pop(),
                onEdit: () async {
                  await innerContext.push<void>(
                    AppRoutes.productEditPath(productId),
                  );
                  if (innerContext.mounted) {
                    unawaited(innerContext.read<ProductDetailCubit>().load());
                    unawaited(innerContext.read<DashboardCubit>().load());
                  }
                },
                onReceiveStock: () => _moveStock(
                  innerContext,
                  AppRoutes.receiveStockPath(productId: productId),
                ),
                onAdjustStock: () => _moveStock(
                  innerContext,
                  AppRoutes.productAdjustStockPath(productId),
                ),
                onOpenMovements: () => innerContext.push(
                  AppRoutes.stockMovementsPath(productId: productId),
                  // The history's subtitle.
                  extra: innerContext
                      .read<ProductDetailCubit>()
                      .state
                      .product
                      ?.name,
                ),
                onEditMinStock: (Product product) =>
                    _editMinStock(innerContext, product),
              ),
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.cashMovements,
        builder: (BuildContext context, GoRouterState state) {
          return BlocProvider<CashMovementsCubit>(
            create: (_) => injector<CashMovementsCubit>(),
            child: CashMovementsScreen(
              cashRegisterName: context
                  .read<CashRegisterCubit>()
                  .state
                  .session
                  ?.cashRegisterName,
              onBack: () {
                // What the drawer should hold changed.
                unawaited(context.read<DashboardCubit>().load());
                context.pop();
              },
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.cashSessions,
        builder: (BuildContext context, GoRouterState state) {
          return BlocProvider<CashSessionsCubit>(
            create: (_) => injector<CashSessionsCubit>(),
            child: CashSessionsScreen(
              onBack: () => context.pop(),
              onOpenSession: (CashSession session) =>
                  context.push(AppRoutes.cashSessionDetailPath(session.id)),
            ),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.cashSessionDetail,
        builder: (BuildContext context, GoRouterState state) {
          return BlocProvider<CashSessionDetailCubit>(
            create: (_) => injector<CashSessionDetailCubit>(
              param1: state.pathParameters['id'],
            ),
            child: CashSessionDetailScreen(onBack: () => context.pop()),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.cashRegisterClose,
        builder: (BuildContext context, GoRouterState state) {
          return BlocProvider<CashCloseCubit>(
            create: (_) => injector<CashCloseCubit>(),
            child: CloseCashSessionScreen(
              onBack: () => context.pop(),
              onOpenSales: () => context.push(AppRoutes.salesHistory),
              onClosed: () {
                context.read<CashRegisterCubit>().markAsClosed();
                unawaited(context.read<DashboardCubit>().load());
                context.go(AppRoutes.sales);
              },
            ),
          );
        },
      ),
      _productFormFlow(),
      _scannerRoute(),
      ..._stockRoutes(),
      ..._orderRoutes(),
    ],
  );
}

/// Opens a stock screen from a product's detail and refreshes the detail
/// (and Inicio's low stock) when the seller comes back.
Future<void> _moveStock(BuildContext context, String location) async {
  await context.push<void>(location);
  if (context.mounted) {
    unawaited(context.read<ProductDetailCubit>().load());
    unawaited(context.read<DashboardCubit>().load());
  }
}

/// Leaves a screen that may be the first one (opened from a link).
void _leave(BuildContext context) =>
    context.canPop() ? context.pop() : context.go(AppRoutes.home);

/// Online orders (inbox, detail, charging, import by link) and the online
/// store settings with its QR poster.
List<RouteBase> _orderRoutes() {
  return <RouteBase>[
    GoRoute(
      path: AppRoutes.notifications,
      builder: (BuildContext context, GoRouterState state) {
        return NotificationsScreen(
          onBack: () => _leave(context),
          onOpen: (NotificationTarget target) =>
              context.push(notificationPath(target)),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.orders,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<OrdersInboxCubit>(
          create: (_) => injector<OrdersInboxCubit>(),
          child: OrdersInboxScreen(
            onBack: () => _leave(context),
            onOpenOrder: (Order order) =>
                context.push(AppRoutes.orderDetailPath(order.id)),
            // Orders come from the web with the API; the link is the demo's.
            onImport: injector.isRegistered<ImportOrderCubit>()
                ? () => context.push(AppRoutes.orderImport)
                : null,
          ),
        );
      },
    ),
    // Also the target of `cumavipos://pos/orders/import?d=…`, the link in
    // the web's WhatsApp message (feature 13).
    GoRoute(
      path: AppRoutes.orderImport,
      redirect: (BuildContext context, GoRouterState state) =>
          injector.isRegistered<ImportOrderCubit>() ? null : AppRoutes.orders,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<ImportOrderCubit>(
          create: (_) => injector<ImportOrderCubit>(),
          child: ImportOrderScreen(
            initialLink: state.uri.queryParameters['d'],
            onClose: () => _leave(context),
            onImported: (Order order) =>
                context.pushReplacement(AppRoutes.orderDetailPath(order.id)),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.orderDetail,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<OrderDetailCubit>(
          create: (_) =>
              injector<OrderDetailCubit>(param1: state.pathParameters['id']),
          child: OrderDetailScreen(
            onBack: () => _leave(context),
            onCheckout: (OrderCheckout checkout) => context.push(
              AppRoutes.orderCheckoutPath(checkout.order.id),
              extra: checkout,
            ),
            onOpenSale: (String saleId) =>
                context.push(AppRoutes.saleDetailPath(saleId)),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.orderCheckout,
      builder: (BuildContext context, GoRouterState state) {
        final OrderCheckout checkout = state.extra! as OrderCheckout;
        final PaymentMethod method = checkout.order.paymentMethod;
        return BlocProvider<CheckoutCubit>(
          create: (_) => CheckoutCubit(
            registerSale: injector<CheckoutOrder>(param1: checkout.order.id),
            getPaymentMethods: injector<GetPaymentMethods>(),
            cart: checkout.cart,
            paymentMethod: method,
          ),
          child: CheckoutScreen(
            onBack: () => context.pop(),
            onCompleted: (Sale sale) {
              unawaited(context.read<DashboardCubit>().load());
              context.pushReplacement(
                AppRoutes.orderCompletedPath(checkout.order.id),
                extra: sale,
              );
            },
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.orderCompleted,
      builder: (BuildContext context, GoRouterState state) {
        final Sale sale = state.extra! as Sale;
        return _withReceiptActions(
          SaleCompletedScreen(
            sale: sale,
            primaryLabel: context.l10n.orderCompletedBackToOrder,
            onNewSale: () => context.pop(),
            onGoHome: () => context.go(AppRoutes.home),
            onOpenReceipt: () =>
                context.push(AppRoutes.salesReceipt, extra: sale),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.onlineStore,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<OnlineStoreCubit>(
          create: (_) => injector<OnlineStoreCubit>(),
          child: Builder(
            builder: (BuildContext innerContext) => OnlineStoreScreen(
              onBack: () => _leave(innerContext),
              onOpenPoster: () {
                final OnlineStoreCubit cubit = innerContext
                    .read<OnlineStoreCubit>();
                innerContext.push(
                  AppRoutes.onlineStorePoster,
                  extra: StorePoster(
                    businessName:
                        innerContext
                            .read<SessionCubit>()
                            .state
                            .business
                            ?.name ??
                        innerContext.l10n.commonDefaultBusinessName,
                    url: cubit.storeUrl ?? '',
                    tagline: cubit.state.saved?.tagline ?? '',
                  ),
                );
              },
            ),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.onlineStorePoster,
      builder: (BuildContext context, GoRouterState state) {
        return StorePosterScreen(
          poster: state.extra! as StorePoster,
          service: injector<StorePosterService>(),
          onBack: () => context.pop(),
        );
      },
    ),
  ];
}

/// Goods receipt, stock adjustment and the movements history.
List<RouteBase> _stockRoutes() {
  return <RouteBase>[
    GoRoute(
      path: AppRoutes.receiveStock,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<ReceiveStockCubit>(
          create: (_) => injector<ReceiveStockCubit>(),
          child: ReceiveStockScreen(
            initialProductId: state.uri.queryParameters['product'],
            onScan: () => _scan(context, ScanPurpose.find),
            onPickSupplier: (BuildContext context) async {
              final Supplier? supplier = await _pickSupplier(context);
              return supplier == null
                  ? null
                  : (id: supplier.id, name: supplier.name);
            },
            onClose: () => context.pop(),
            onSaved: () => context.pop(),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.productAdjustStock,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<AdjustStockCubit>(
          create: (_) =>
              injector<AdjustStockCubit>(param1: state.pathParameters['id']),
          child: AdjustStockScreen(
            onClose: () => context.pop(),
            onSaved: () => context.pop(),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.stockMovements,
      builder: (BuildContext context, GoRouterState state) {
        final String? productId = state.uri.queryParameters['product'];
        return BlocProvider<StockMovementsCubit>(
          create: (_) => injector<StockMovementsCubit>(param1: productId),
          child: StockMovementsScreen(
            productName: state.extra as String?,
            onBack: () => context.pop(),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.reorder,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<ReorderCubit>(
          create: (_) => injector<ReorderCubit>(),
          child: ReorderScreen(
            onBack: () => context.pop(),
            onCreateOrder:
                context.read<SessionCubit>().state.can('purchase.create')
                ? (PurchaseOrderDraft draft) =>
                      context.push<void>(AppRoutes.purchaseNew, extra: draft)
                : null,
          ),
        );
      },
    ),
    ..._transferRoutes(),
  ];
}

/// "Reponer stock" is for whoever restocks or buys.
bool _canReorder(BuildContext context) {
  final SessionInfo session = context.read<SessionCubit>().state;
  return session.can('stock.adjust') || session.can('purchase.create');
}

/// "Stock mínimo" of [product]: saves what changed, then refreshes the
/// detail and the home's low stock count.
Future<void> _editMinStock(BuildContext context, Product product) async {
  final List<MinStockChange>? changes = await MinStockSheet.show(
    context,
    product: product,
    threshold: StockRules.lowStockThreshold,
  );
  if (changes == null || changes.isEmpty || !context.mounted) return;
  final Result<void> result = await injector<SetMinStock>()(changes);
  if (!context.mounted) return;
  switch (result) {
    case Success<void>():
      _toast(context, context.l10n.minStockSaved);
      unawaited(context.read<ProductDetailCubit>().load());
      unawaited(context.read<DashboardCubit>().load());
    case Failed<void>(:final Failure failure):
      _toast(context, failure.localizedMessage(context.l10n));
  }
}

/// Transfers between branches: the list, a new one and one in detail.
List<RouteBase> _transferRoutes() {
  return <RouteBase>[
    GoRoute(
      path: AppRoutes.transfers,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<TransfersCubit>(
          create: (_) => injector<TransfersCubit>(),
          child: Builder(
            builder: (BuildContext innerContext) => TransfersScreen(
              onBack: () => innerContext.pop(),
              onNewTransfer:
                  innerContext.read<SessionCubit>().state.can(
                    'stock.transfer_send',
                  )
                  ? () async {
                      await innerContext.push<void>(AppRoutes.transferNew);
                      if (innerContext.mounted) {
                        unawaited(innerContext.read<TransfersCubit>().load());
                      }
                    }
                  : null,
              onOpenTransfer: (StockTransfer transfer) async {
                await innerContext.push<void>(
                  AppRoutes.transferDetailPath(transfer.id),
                );
                if (innerContext.mounted) {
                  unawaited(innerContext.read<TransfersCubit>().load());
                }
              },
            ),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.transferNew,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<TransferFormCubit>(
          create: (_) => injector<TransferFormCubit>(),
          child: TransferFormScreen(
            onClose: () => context.pop(),
            // The new transfer opens in place of the form.
            onSaved: (StockTransfer transfer) => context.pushReplacement(
              AppRoutes.transferDetailPath(transfer.id),
            ),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.transferDetail,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<TransferDetailCubit>(
          create: (_) =>
              injector<TransferDetailCubit>(param1: state.pathParameters['id']),
          child: TransferDetailScreen(onBack: () => context.pop()),
        );
      },
    ),
  ];
}

/// Sends or receives transfers, with more than one branch to move to.
bool _canTransfer(BuildContext context) {
  final SessionInfo session = context.read<SessionCubit>().state;
  return (session.membership?.branches.length ?? 0) > 1 &&
      (session.can('stock.transfer_send') ||
          session.can('stock.transfer_receive'));
}

/// Opens the scanner; resolves with the code, or `null` if it was closed.
Future<String?> _scan(BuildContext context, ScanPurpose purpose) =>
    context.push<String>(
      Uri(
        path: AppRoutes.scan,
        queryParameters: <String, String>{'purpose': purpose.name},
      ).toString(),
    );

GoRoute _scannerRoute() {
  return GoRoute(
    path: AppRoutes.scan,
    builder: (BuildContext context, GoRouterState state) {
      return ScannerScreen(
        purpose:
            ScanPurpose.values
                .asNameMap()[state.uri.queryParameters['purpose']] ??
            ScanPurpose.sell,
        camera: injector<BarcodeCamera>(),
        // While the catalog is mocked, codes of the demo products.
        demoCodes: CatalogSeedData.demoScanCodes,
        onCode: (String code) => context.pop(code),
        onClose: () => context.pop(),
      );
    },
  );
}

/// Registration steps share a single [RegistrationCubit].
ShellRoute _registrationFlow() {
  return ShellRoute(
    builder: (BuildContext context, GoRouterState state, Widget child) {
      return BlocProvider<RegistrationCubit>(
        create: (_) => injector<RegistrationCubit>(),
        child: child,
      );
    },
    routes: <RouteBase>[
      GoRoute(
        path: AppRoutes.register,
        builder: (BuildContext context, GoRouterState state) {
          return RegisterAccountScreen(
            onBack: () => context.go(AppRoutes.signIn),
            onAccountReady: () => context.go(AppRoutes.registerBusiness),
            onSignIn: () => context.go(AppRoutes.signIn),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.registerBusiness,
        builder: (BuildContext context, GoRouterState state) {
          return BusinessProfileScreen(
            onBack: () => context.go(AppRoutes.register),
            onSaved: () => context.go(AppRoutes.registerSetup),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.registerSetup,
        builder: (BuildContext context, GoRouterState state) {
          return SalesSetupScreen(
            onBack: () => context.go(AppRoutes.registerBusiness),
            onCompleted: () => context.go(AppRoutes.registerReady),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.registerReady,
        builder: (BuildContext context, GoRouterState state) {
          return BusinessReadyScreen(
            onCreateProduct: () async {
              await context.read<SessionCubit>().refresh();
              if (context.mounted) context.go(AppRoutes.productForm);
            },
            onOpenCashRegister: () async {
              await context.read<SessionCubit>().refresh();
              if (context.mounted) context.go(AppRoutes.sales);
            },
            onGoHome: () async {
              await context.read<SessionCubit>().refresh();
              if (context.mounted) context.go(AppRoutes.home);
            },
          );
        },
      ),
    ],
  );
}

/// The three tabs of the POS.
StatefulShellRoute _mainShell() {
  return StatefulShellRoute.indexedStack(
    builder:
        (
          BuildContext context,
          GoRouterState state,
          StatefulNavigationShell navigationShell,
        ) {
          return MainShellScreen(
            navigationShell: navigationShell,
            onOpenOrder: (String orderId) =>
                context.push(AppRoutes.orderDetailPath(orderId)),
          );
        },
    branches: <StatefulShellBranch>[
      StatefulShellBranch(
        routes: <RouteBase>[
          GoRoute(
            path: AppRoutes.home,
            builder: (BuildContext context, GoRouterState state) {
              return DashboardScreen(
                onStartSale: () => context.go(AppRoutes.sales),
                onOpenInventory: () => context.go(AppRoutes.inventory),
                onOpenMore: () => context.push(AppRoutes.more),
                onOpenSalesHistory: () => context.push(AppRoutes.salesHistory),
                onOpenOrders: () => context.push(AppRoutes.orders),
                onOpenNotifications: () =>
                    context.push(AppRoutes.notifications),
                onOpenReorder: _canReorder(context)
                    ? () => context.push(AppRoutes.reorder)
                    : null,
              );
            },
          ),
        ],
      ),
      StatefulShellBranch(
        routes: <RouteBase>[
          GoRoute(
            path: AppRoutes.sales,
            builder: (BuildContext context, GoRouterState state) {
              return BlocProvider<CatalogCubit>(
                create: (_) => injector<CatalogCubit>(),
                child: SalesTabScreen(
                  onOpenCatalog: ({String? categoryId}) => context.push(
                    Uri(
                      path: AppRoutes.salesCatalog,
                      queryParameters: categoryId == null
                          ? null
                          : <String, String>{'category': categoryId},
                    ).toString(),
                  ),
                  onCheckout: () => context.push(AppRoutes.salesCheckout),
                  onCloseCashRegister: () =>
                      context.push(AppRoutes.cashRegisterClose),
                  onOpenCashMovements: () =>
                      context.push(AppRoutes.cashMovements),
                  onScan: () => _scan(context, ScanPurpose.sell),
                ),
              );
            },
          ),
        ],
      ),
      StatefulShellBranch(
        routes: <RouteBase>[
          GoRoute(
            path: AppRoutes.inventory,
            builder: (BuildContext context, GoRouterState state) {
              return BlocProvider<CatalogCubit>(
                create: (_) => injector<CatalogCubit>(),
                child: Builder(
                  builder: (BuildContext innerContext) => InventoryScreen(
                    onCreateProduct: () async {
                      await innerContext.push<void>(AppRoutes.productForm);
                      if (innerContext.mounted) {
                        unawaited(innerContext.read<CatalogCubit>().load());
                      }
                    },
                    onManageCategories: () async {
                      await innerContext.push<void>(AppRoutes.categories);
                      // Names, order or archived categories may have changed.
                      if (innerContext.mounted) {
                        unawaited(innerContext.read<CatalogCubit>().load());
                      }
                    },
                    onScan: () => _scan(innerContext, ScanPurpose.find),
                    onReceiveStock: () async {
                      await innerContext.push<void>(AppRoutes.receiveStock);
                      if (innerContext.mounted) {
                        unawaited(innerContext.read<CatalogCubit>().load());
                        unawaited(innerContext.read<DashboardCubit>().load());
                      }
                    },
                    onOpenReorder: _canReorder(innerContext)
                        ? () async {
                            await innerContext.push<void>(AppRoutes.reorder);
                            if (innerContext.mounted) {
                              unawaited(
                                innerContext.read<CatalogCubit>().load(),
                              );
                            }
                          }
                        : null,
                    onOpenTransfers: _canTransfer(innerContext)
                        ? () async {
                            await innerContext.push<void>(AppRoutes.transfers);
                            if (innerContext.mounted) {
                              unawaited(
                                innerContext.read<CatalogCubit>().load(),
                              );
                            }
                          }
                        : null,
                    onCreateWithBarcode: (String barcode) async {
                      await innerContext.push<void>(
                        Uri(
                          path: AppRoutes.productForm,
                          queryParameters: <String, String>{'barcode': barcode},
                        ).toString(),
                      );
                      if (innerContext.mounted) {
                        unawaited(innerContext.read<CatalogCubit>().load());
                      }
                    },
                    onOpenProduct: (Product product) async {
                      await innerContext.push<void>(
                        AppRoutes.productDetailPath(product.id),
                      );
                      // Stock or data may have changed while editing.
                      if (innerContext.mounted) {
                        unawaited(innerContext.read<CatalogCubit>().load());
                      }
                    },
                  ),
                ),
              );
            },
          ),
        ],
      ),
    ],
  );
}

/// Sale screens pushed over the shell: catalog, checkout, result, receipt.
List<RouteBase> _salesRoutes() {
  return <RouteBase>[
    GoRoute(
      path: AppRoutes.salesCatalog,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<CatalogCubit>(
          create: (_) => injector<CatalogCubit>(),
          child: ProductSearchScreen(
            initialCategoryId: state.uri.queryParameters['category'],
            onBack: () => context.pop(),
            onScan: () => _scan(context, ScanPurpose.sell),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.salesCheckout,
      builder: (BuildContext context, GoRouterState state) {
        final CartCubit cartCubit = context.read<CartCubit>();
        return BlocProvider<CheckoutCubit>(
          create: (_) => injector<CheckoutCubit>(param1: cartCubit.state.cart),
          child: CheckoutScreen(
            onBack: () => context.pop(),
            onCartChanged: cartCubit.replaceCart,
            onPickCustomer:
                context.read<SessionCubit>().state.can('customer.view')
                ? () => _pickCustomer(context)
                : null,
            onCompleted: (Sale sale) {
              cartCubit.clear();
              unawaited(context.read<DashboardCubit>().load());
              context.go(AppRoutes.salesCompleted, extra: sale);
            },
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.salesCompleted,
      builder: (BuildContext context, GoRouterState state) {
        final Sale sale = state.extra! as Sale;
        return _withReceiptActions(
          SaleCompletedScreen(
            sale: sale,
            onNewSale: () async {
              await context.read<CartCubit>().startNewSale();
              if (context.mounted) context.go(AppRoutes.sales);
            },
            onGoHome: () => context.go(AppRoutes.home),
            onOpenReceipt: () =>
                context.push(AppRoutes.salesReceipt, extra: sale),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.salesHistory,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<SalesHistoryCubit>(
          create: (_) => injector<SalesHistoryCubit>(),
          child: SalesHistoryScreen(
            onBack: () => context.pop(),
            onOpenSale: (Sale sale) =>
                context.push(AppRoutes.saleDetailPath(sale.id)),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.saleDetail,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<SaleDetailCubit>(
          create: (_) =>
              injector<SaleDetailCubit>(param1: state.pathParameters['id']),
          child: SaleDetailScreen(
            onBack: () => context.pop(),
            onOpenReceipt: (Receipt receipt) =>
                context.push(AppRoutes.salesReceipt, extra: receipt),
            onReturn: () async {
              await context.push<void>(
                AppRoutes.saleReturnPath(state.pathParameters['id']!),
              );
              // Inicio shows net sales: a refund changes them.
              if (context.mounted) {
                unawaited(context.read<DashboardCubit>().load());
              }
            },
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.saleReturn,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<ReturnSaleCubit>(
          create: (_) =>
              injector<ReturnSaleCubit>(param1: state.pathParameters['id']),
          child: ReturnSaleScreen(
            onClose: () => context.pop(),
            onSaved: () => context.pop(),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.salesReceipt,
      builder: (BuildContext context, GoRouterState state) {
        return _withReceiptActions(
          ReceiptScreen(
            // A sale's receipt, or a return's (built by the sale detail).
            receipt: switch (state.extra) {
              final Receipt receipt => receipt,
              final Object? sale => Receipt(sale: sale! as Sale),
            },
            prepare: injector<PrepareReceipt>().call,
            onBack: () => context.pop(),
          ),
        );
      },
    ),
  ];
}

/// Screens that show a receipt can print it and share it.
Widget _withReceiptActions(Widget screen) {
  return MultiBlocProvider(
    providers: <BlocProvider<dynamic>>[
      BlocProvider<PrintReceiptCubit>(
        create: (_) => injector<PrintReceiptCubit>(),
      ),
      BlocProvider<ShareReceiptCubit>(
        create: (_) => injector<ShareReceiptCubit>(),
      ),
    ],
    child: screen,
  );
}

/// The "Más" hub, the business settings and the categories.
List<RouteBase> _accountRoutes() {
  return <RouteBase>[
    GoRoute(
      path: AppRoutes.categories,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<CategoriesCubit>(
          create: (_) => injector<CategoriesCubit>(),
          child: CategoriesScreen(onBack: () => context.pop()),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.more,
      builder: (BuildContext context, GoRouterState state) {
        final DeviceLock lock = injector<DeviceLock>();
        return BlocProvider<SignOutCubit>(
          create: (_) => injector<SignOutCubit>(),
          child: ListenableBuilder(
            listenable: lock,
            builder: (BuildContext context, _) => MoreScreen(
              onBack: () => context.pop(),
              onEditBusiness: () => context.push(AppRoutes.moreBusiness),
              onOpenCategories: () => context.push(AppRoutes.categories),
              onOpenSalesHistory: () => context.push(AppRoutes.salesHistory),
              onOpenStockMovements: () =>
                  context.push(AppRoutes.stockMovementsPath()),
              onOpenOrders: () => context.push(AppRoutes.orders),
              onOpenPaymentMethods: () =>
                  context.push(AppRoutes.paymentMethods),
              onOpenCashRegisters: () => context.push(AppRoutes.cashRegisters),
              onOpenBusinessRules: () => context.push(AppRoutes.businessRules),
              onOpenTeam: () => context.push(AppRoutes.team),
              onOpenActivity: () => context.push(AppRoutes.activity),
              onOpenCustomers: () => context.push(AppRoutes.customers),
              onOpenPurchases: () => context.push(AppRoutes.purchases),
              onOpenCashSessions: () => context.push(AppRoutes.cashSessions),
              onOpenTransfers: _canTransfer(context)
                  ? () => context.push(AppRoutes.transfers)
                  : null,
              onOpenOnlineStore: () => context.push(AppRoutes.onlineStore),
              onSwitchContext: () => context.push(AppRoutes.selectContext),
              onSignedOut: () async {
                context.read<CartCubit>().clear();
                await injector<DeviceLock>().unlock();
                if (!context.mounted) return;
                await context.read<SessionCubit>().refresh();
                if (context.mounted) context.go(AppRoutes.signIn);
              },
              onSwitchUser: () => QuickSwitchSheet.show(
                context,
                createCubit: () => injector<QuickSwitchCubit>(),
                onSwitched: (PinUser user) =>
                    unawaited(_afterUserSwitch(context, user)),
                onSignInWithEmail: () => unawaited(_signInWithEmail(context)),
              ),
              onLock: () => unawaited(injector<DeviceLock>().lock()),
              onOpenPin: () => context.push(AppRoutes.myPin),
              autoLockMinutes: lock.autoLockMinutes,
              onAutoLockChanged: (int minutes) =>
                  unawaited(lock.setAutoLock(minutes)),
            ),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.activity,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<ActivityCubit>(
          create: (_) => injector<ActivityCubit>(),
          child: ActivityScreen(onBack: () => context.pop()),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.myPin,
      builder: (BuildContext context, GoRouterState state) {
        final SessionInfo session = context.read<SessionCubit>().state;
        return SetPinScreen(
          hasPin: session.membership?.hasPin ?? false,
          onSave: injector<SetPin>().call,
          onSaved: () async {
            final ScaffoldMessengerState messenger = ScaffoldMessenger.of(
              context,
            );
            final String saved = context.l10n.pinFormSaved;
            await context.read<SessionCubit>().refresh();
            messenger.showSnackBar(SnackBar(content: Text(saved)));
            if (context.mounted) context.pop();
          },
          onBack: () => context.pop(),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.customers,
      builder: (BuildContext context, GoRouterState state) {
        final SessionInfo session = context.read<SessionCubit>().state;
        return BlocProvider<CustomersCubit>(
          create: (_) => injector<CustomersCubit>(),
          child: CustomersScreen(
            onBack: () => context.pop(),
            onOpenCustomer: (Customer customer) =>
                context.push<void>(AppRoutes.customerDetailPath(customer.id)),
            onAddCustomer: session.can('customer.manage')
                ? () async {
                    final Customer? created = await _createCustomer(context);
                    if (created != null && context.mounted) {
                      _toast(
                        context,
                        context.l10n.customerCreated(created.name),
                      );
                    }
                  }
                : null,
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.purchases,
      builder: (BuildContext context, GoRouterState state) {
        final SessionInfo session = context.read<SessionCubit>().state;
        final bool canManage = session.can('supplier.manage');
        return MultiBlocProvider(
          providers: <BlocProvider<dynamic>>[
            BlocProvider<PurchaseOrdersCubit>(
              create: (_) => injector<PurchaseOrdersCubit>(),
            ),
            BlocProvider<PayablesCubit>(
              create: (_) => injector<PayablesCubit>(),
            ),
            BlocProvider<SuppliersCubit>(
              create: (_) => injector<SuppliersCubit>(param1: true),
            ),
          ],
          child: PurchasesScreen(
            onBack: () => context.pop(),
            onOpenOrder: (PurchaseOrder order) =>
                context.push<void>(AppRoutes.purchaseDetailPath(order.id)),
            onNewOrder: session.can('purchase.create')
                ? () => context.push<void>(AppRoutes.purchaseNew)
                : null,
            onOpenSupplier: canManage
                ? (Supplier supplier) => _editSupplier(context, supplier)
                : null,
            onOpenReorder: _canReorder(context)
                ? () => context.push<void>(AppRoutes.reorder)
                : null,
            onAddSupplier: canManage
                ? () async {
                    final Supplier? created = await _createSupplier(context);
                    if (created != null && context.mounted) {
                      _toast(
                        context,
                        context.l10n.supplierCreated(created.name),
                      );
                    }
                  }
                : null,
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.purchaseNew,
      // `extra`: a draft to start from (the reorder list's).
      builder: (BuildContext context, GoRouterState state) => _purchaseForm(
        context,
        null,
        initialDraft: switch (state.extra) {
          final PurchaseOrderDraft draft => draft,
          _ => null,
        },
      ),
    ),
    GoRoute(
      path: AppRoutes.purchaseDetail,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<PurchaseDetailCubit>(
          create: (_) =>
              injector<PurchaseDetailCubit>(param1: state.pathParameters['id']),
          child: PurchaseDetailScreen(
            onBack: () => context.pop(),
            onEdit: (PurchaseOrder order) =>
                context.push<void>(AppRoutes.purchaseEditPath(order.id)),
            onReceive: (PurchaseOrder order) async {
              await context.push<void>(AppRoutes.purchaseReceivePath(order.id));
              // The stock (and its value) may have changed.
              if (context.mounted) {
                unawaited(context.read<DashboardCubit>().load());
              }
            },
            openCashSessionId:
                context.read<SessionCubit>().state.can('cash.movement')
                ? () {
                    final CashRegisterState cash = context
                        .read<CashRegisterCubit>()
                        .state;
                    return cash.isOpen ? cash.session?.id : null;
                  }
                : null,
            onPaidFromCash: () {
              // The expected cash of the drawer went down.
              unawaited(context.read<CashRegisterCubit>().load());
              unawaited(context.read<DashboardCubit>().load());
            },
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.purchaseEdit,
      builder: (BuildContext context, GoRouterState state) =>
          _purchaseForm(context, state.pathParameters['id']),
    ),
    GoRoute(
      path: AppRoutes.purchaseReceive,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<ReceivePurchaseCubit>(
          create: (_) => injector<ReceivePurchaseCubit>(
            param1: state.pathParameters['id'],
          ),
          child: ReceivePurchaseScreen(
            onClose: () => context.pop(),
            onSaved: (_) => context.pop(),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.customerDetail,
      builder: (BuildContext context, GoRouterState state) {
        final SessionInfo session = context.read<SessionCubit>().state;
        final bool canManage = session.can('customer.manage');
        return BlocProvider<CustomerDetailCubit>(
          create: (_) =>
              injector<CustomerDetailCubit>(param1: state.pathParameters['id']),
          child: Builder(
            builder: (BuildContext innerContext) => CustomerDetailScreen(
              onBack: () => innerContext.pop(),
              onOpenSale: (Sale sale) =>
                  innerContext.push(AppRoutes.salesReceipt, extra: sale),
              onWhatsApp: (Customer customer) => unawaited(
                injector<ExternalLauncher>().openWhatsApp(
                  phone: customer.phone!,
                  message: innerContext.l10n.customerDetailWhatsAppMessage(
                    customer.name,
                    session.business?.name ??
                        innerContext.l10n.commonDefaultBusinessName,
                  ),
                ),
              ),
              onCall: (String phone) =>
                  unawaited(injector<ExternalLauncher>().callPhone(phone)),
              onEdit: canManage
                  ? (Customer customer) => _editCustomer(innerContext, customer)
                  : null,
              canDelete: canManage,
              showSales: session.can('sale.view_all'),
            ),
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.team,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<TeamCubit>(
          create: (_) => injector<TeamCubit>(),
          child: TeamScreen(
            onBack: () => context.pop(),
            onShare: (String text) async {
              await injector<ExternalLauncher>().shareText(text);
            },
            onOwnAccessChanged: () async {
              await injector<LoadMemberships>()(const NoParams());
              if (context.mounted) {
                await context.read<SessionCubit>().refresh();
              }
            },
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.businessRules,
      builder: (BuildContext context, GoRouterState state) =>
          BusinessRulesScreen(onBack: () => context.pop()),
    ),
    GoRoute(
      path: AppRoutes.cashRegisters,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<CashRegistersCubit>(
          create: (_) => injector<CashRegistersCubit>(),
          child: CashRegistersScreen(
            branchName: context.read<SessionCubit>().state.branch?.name,
            onBack: () {
              // A register may have been turned off or renamed.
              unawaited(context.read<CashRegisterCubit>().load());
              context.pop();
            },
          ),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.paymentMethods,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<PaymentMethodsCubit>(
          create: (_) => injector<PaymentMethodsCubit>(),
          child: PaymentMethodsScreen(onBack: () => context.pop()),
        );
      },
    ),
    GoRoute(
      path: AppRoutes.moreBusiness,
      redirect: (BuildContext context, GoRouterState state) =>
          context.read<SessionCubit>().state.business == null
          ? AppRoutes.more
          : null,
      builder: (BuildContext context, GoRouterState state) {
        return BlocProvider<BusinessSettingsCubit>(
          create: (_) => injector<BusinessSettingsCubit>(
            param1: context.read<SessionCubit>().state.business,
          ),
          child: BusinessSettingsScreen(
            onBack: () => context.pop(),
            onSaved: () async {
              unawaited(context.read<DashboardCubit>().load());
              await context.read<SessionCubit>().refresh();
              if (context.mounted) context.pop();
            },
          ),
        );
      },
    ),
  ];
}

/// The product form and its photo editor share a [ProductFormCubit].
ShellRoute _productFormFlow() {
  return ShellRoute(
    builder: (BuildContext context, GoRouterState state, Widget child) {
      return BlocProvider<ProductFormCubit>(
        create: (_) => injector<ProductFormCubit>(),
        child: child,
      );
    },
    routes: <RouteBase>[
      GoRoute(
        path: AppRoutes.productForm,
        builder: (BuildContext context, GoRouterState state) {
          return ProductFormScreen(
            initialBarcode: state.uri.queryParameters['barcode'],
            onScanBarcode: () => _scan(context, ScanPurpose.assign),
            onClose: () => context.go(AppRoutes.inventory),
            onAdjustPhoto: () => context.push(AppRoutes.productPhoto),
            onSaved: (_) {
              unawaited(context.read<DashboardCubit>().load());
              context.go(AppRoutes.inventory);
            },
          );
        },
      ),
      GoRoute(
        path: AppRoutes.productPhoto,
        builder: (BuildContext context, GoRouterState state) {
          return BackgroundRemovalScreen(onDone: () => context.pop());
        },
      ),
      GoRoute(
        path: AppRoutes.productEdit,
        builder: (BuildContext context, GoRouterState state) {
          final String productId = state.pathParameters['id']!;
          return ProductFormScreen(
            productId: productId,
            onScanBarcode: () => _scan(context, ScanPurpose.assign),
            onClose: () => context.pop(),
            onAdjustPhoto: () =>
                context.push(AppRoutes.productEditPhotoPath(productId)),
            onSaved: (_) => context.pop(),
          );
        },
      ),
      GoRoute(
        path: AppRoutes.productEditPhoto,
        builder: (BuildContext context, GoRouterState state) {
          return BackgroundRemovalScreen(onDone: () => context.pop());
        },
      ),
    ],
  );
}

/// Where a notification (or a tapped push) leads.
String notificationPath(NotificationTarget target) => switch (target) {
  OrderTarget(:final String id) => AppRoutes.orderDetailPath(id),
  CashSessionTarget(:final String id) => AppRoutes.cashSessionDetailPath(id),
  TransferTarget(:final String id) => AppRoutes.transferDetailPath(id),
  PurchaseTarget(:final String id) => AppRoutes.purchaseDetailPath(id),
  // The list is of the active branch, where the alert most likely came
  // from.
  LowStockTarget() => AppRoutes.reorder,
};

/// Someone else took the phone with their PIN: cart, cash and figures
/// belong to the previous user, as when changing branch.
Future<void> _afterUserSwitch(BuildContext context, PinUser user) async {
  final ScaffoldMessengerState messenger = ScaffoldMessenger.of(context);
  final String welcome = context.l10n.quickSwitchWelcome(user.name);
  context.read<CartCubit>().clear();
  await context.read<SessionCubit>().refresh();
  if (!context.mounted) return;
  unawaited(context.read<BusinessRulesCubit>().load());
  unawaited(context.read<NotificationsCubit>().load());
  unawaited(context.read<OrdersBadgeCubit>().load());
  await context.read<CashRegisterCubit>().load();
  if (!context.mounted) return;
  await context.read<DashboardCubit>().load();
  await injector<DeviceLock>().unlock();
  if (context.mounted) context.go(AppRoutes.home);
  messenger.showSnackBar(SnackBar(content: Text(welcome)));
}

/// "Entrar con correo y contraseña" from the PIN pad: the current session
/// ends here.
Future<void> _signInWithEmail(BuildContext context) async {
  context.read<CartCubit>().clear();
  await injector<SignOut>()(const NoParams());
  await injector<DeviceLock>().unlock();
  if (!context.mounted) return;
  await context.read<SessionCubit>().refresh();
  if (context.mounted) context.go(AppRoutes.signIn);
}

void _toast(BuildContext context, String message) =>
    ScaffoldMessenger.of(context)
        .showSnackBar(SnackBar(content: Text(message)));

/// "Nuevo cliente" over [context]'s navigator; the customer created, or
/// `null` if it was closed.
Future<Customer?> _createCustomer(BuildContext context) =>
    Navigator.of(context).push<Customer>(
      MaterialPageRoute<Customer>(
        builder: (BuildContext formContext) => CustomerFormScreen(
          onSave: (CustomerDraft draft) =>
              injector<SaveCustomer>()((id: null, draft: draft)),
          onSaved: (Customer customer) =>
              Navigator.of(formContext).pop(customer),
        ),
      ),
    );

/// "Editar cliente" of the card's [CustomerDetailCubit].
Future<void> _editCustomer(BuildContext context, Customer customer) {
  final CustomerDetailCubit cubit = context.read<CustomerDetailCubit>();
  return Navigator.of(context).push<void>(
    MaterialPageRoute<void>(
      builder: (BuildContext formContext) => CustomerFormScreen(
        initial: customer.toDraft(),
        onSave: cubit.save,
        onSaved: (_) {
          Navigator.of(formContext).pop();
          _toast(context, context.l10n.customerSaved);
        },
      ),
    ),
  );
}

/// "Nuevo proveedor" over [context]'s navigator; the supplier created, or
/// `null` if it was closed.
Future<Supplier?> _createSupplier(BuildContext context) =>
    Navigator.of(context).push<Supplier>(
      MaterialPageRoute<Supplier>(
        builder: (BuildContext formContext) => SupplierFormScreen(
          onSave: (SupplierDraft draft) =>
              injector<SaveSupplier>()((id: null, draft: draft)),
          onSaved: (Supplier supplier) =>
              Navigator.of(formContext).pop(supplier),
        ),
      ),
    );

/// "Editar proveedor" (also deactivates it).
Future<void> _editSupplier(BuildContext context, Supplier supplier) =>
    Navigator.of(context).push<void>(
      MaterialPageRoute<void>(
        builder: (BuildContext formContext) => SupplierFormScreen(
          initial: supplier.toDraft(),
          onSave: (SupplierDraft draft) =>
              injector<SaveSupplier>()((id: supplier.id, draft: draft)),
          onSaved: (Supplier saved) {
            Navigator.of(formContext).pop();
            _toast(context, context.l10n.supplierSaved(saved.name));
          },
        ),
      ),
    );

/// "Nueva orden de compra" ([orderId] `null`, maybe from [initialDraft]) or
/// the edit of a draft. A new order opens in place of the form; an edit goes
/// back to its detail.
Widget _purchaseForm(
  BuildContext context,
  String? orderId, {
  PurchaseOrderDraft? initialDraft,
}) {
  return BlocProvider<PurchaseFormCubit>(
    create: (_) =>
        injector<PurchaseFormCubit>(param1: orderId, param2: initialDraft),
    child: PurchaseFormScreen(
      canConfirm: context.read<SessionCubit>().state.can('purchase.confirm'),
      onScan: () => _scan(context, ScanPurpose.find),
      onPickSupplier: (BuildContext context) async {
        final Supplier? supplier = await _pickSupplier(context);
        return supplier == null ? null : (id: supplier.id, name: supplier.name);
      },
      onClose: () => context.pop(),
      onSaved: (PurchaseOrder order) => orderId == null
          ? context.pushReplacement(AppRoutes.purchaseDetailPath(order.id))
          : context.pop(),
    ),
  );
}

/// The supplier of a purchase or a goods receipt: search one, or create it
/// if allowed.
Future<Supplier?> _pickSupplier(BuildContext context) =>
    SupplierPickerSheet.show(
      context,
      createCubit: () => injector<SuppliersCubit>(param1: false),
      onCreate: context.read<SessionCubit>().state.can('supplier.manage')
          ? _createSupplier
          : null,
    );

/// The checkout's customer: search one, or create it if allowed.
Future<SaleCustomer?> _pickCustomer(BuildContext context) async {
  final bool canCreate = context.read<SessionCubit>().state.can(
    'customer.manage',
  );
  final Customer? customer = await CustomerPickerSheet.show(
    context,
    createCubit: () => injector<CustomersCubit>(),
    onCreate: canCreate ? _createCustomer : null,
  );
  return customer?.toSaleCustomer();
}
