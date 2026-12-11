import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/activity/presentation/activity_cubit.dart';
import 'package:cumavi_pos_mobile/features/activity/presentation/activity_screen.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/registration_cubit.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/session_cubit.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/screens/business_profile_screen.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/screens/business_ready_screen.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/screens/register_account_screen.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/screens/sales_setup_screen.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/cubit/cash_close_cubit.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/cubit/cash_register_cubit.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/screens/close_cash_session_screen.dart';
import 'package:cumavi_pos_mobile/features/cash_register/presentation/views/open_cash_session_view.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/datasources/catalog_seed_data.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product_variant.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/services/photo_capturer.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/cubit/catalog_cubit.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/cubit/product_form_cubit.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/screens/background_removal_screen.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/screens/inventory_screen.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/screens/product_form_screen.dart';
import 'package:cumavi_pos_mobile/features/catalog/presentation/widgets/min_stock_sheet.dart';
import 'package:cumavi_pos_mobile/features/customers/domain/customers.dart';
import 'package:cumavi_pos_mobile/features/customers/presentation/customer_detail_cubit.dart';
import 'package:cumavi_pos_mobile/features/customers/presentation/customer_detail_screen.dart';
import 'package:cumavi_pos_mobile/features/customers/presentation/customer_form_screen.dart';
import 'package:cumavi_pos_mobile/features/customers/presentation/customers_cubit.dart';
import 'package:cumavi_pos_mobile/features/customers/presentation/customers_screen.dart';
import 'package:cumavi_pos_mobile/features/dashboard/presentation/cubit/dashboard_cubit.dart';
import 'package:cumavi_pos_mobile/features/dashboard/presentation/screens/dashboard_screen.dart';
import 'package:cumavi_pos_mobile/features/inventory/presentation/cubit/reorder_cubit.dart';
import 'package:cumavi_pos_mobile/features/inventory/presentation/screens/reorder_screen.dart';
import 'package:cumavi_pos_mobile/features/orders/presentation/cubit/orders_badge_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/domain/suppliers.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/payables_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_detail_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_detail_screen.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_form_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_form_screen.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_orders_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchases_screen.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/receive_purchase_screen.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/supplier_form_screen.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/suppliers_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/suppliers_screen.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/quick_switch_cubit.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/quick_switch_view.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/set_pin_screen.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/cart.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/receipt.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_line.dart';
import 'package:cumavi_pos_mobile/features/sales/domain/entities/sale_payment.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/cubit/cart_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/cubit/checkout_cubit.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/screens/checkout_screen.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/screens/product_search_screen.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/screens/receipt_screen.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/screens/sale_completed_screen.dart';
import 'package:cumavi_pos_mobile/features/sales/presentation/views/sale_view.dart';
import 'package:cumavi_pos_mobile/features/team/presentation/role_screens.dart';
import 'package:cumavi_pos_mobile/features/team/presentation/team_cubit.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:intl/date_symbol_data_local.dart';

import 'helpers/load_app_fonts.dart';

typedef AnyBlocProvider = BlocProvider<StateStreamableSource<Object?>>;

/// Products with variants are sold in one of them.
ProductVariant? firstAvailableVariant(Product product) => product.variants
    .where((ProductVariant variant) => variant.isAvailable)
    .firstOrNull;

/// Renders every screen at phone size.
///
/// Layout errors (overflows) fail the test, so this suite is the safety net
/// that keeps the screens matching the mockups as the code grows.
void main() {
  setUpAll(loadAppFonts);

  setUp(() async {
    await GetIt.instance.reset();
    await initializeDateFormatting('es');
    configureDependencies(deviceServices: DeviceServices.demo);
  });

  Future<void> pumpScreen(
    WidgetTester tester,
    Widget screen, {
    List<AnyBlocProvider> providers = const <AnyBlocProvider>[],
  }) async {
    tester.view
      ..physicalSize = const Size(1170, 2532)
      ..devicePixelRatio = 3;
    addTearDown(tester.view.reset);

    await tester.pumpWidget(
      MultiBlocProvider(
        providers: <AnyBlocProvider>[
          BlocProvider<SessionCubit>(
            create: (_) => injector<SessionCubit>()..refresh(),
          ),
          ...providers,
        ],
        child: MaterialApp(
          theme: AppTheme.light(),
          locale: AppLocale.bolivianSpanish,
          supportedLocales: AppLocalizations.supportedLocales,
          localizationsDelegates: AppLocalizations.localizationsDelegates,
          home: screen,
        ),
      ),
    );
    // The mocks answer after a simulated latency; advance the fake clock past
    // it before waiting for animations to finish.
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
  }

  Sale buildSale() {
    return Sale(
      id: 'sale-1',
      number: 19,
      createdAt: DateTime(2026, 9, 17, 11, 24),
      lines: const <SaleLine>[
        SaleLine(
          id: 'sale-1-0',
          productId: 'p-001',
          productName: 'Zapatillas urbanas rojas',
          unitPrice: 450,
          quantity: 1,
        ),
        SaleLine(
          id: 'sale-1-1',
          productId: 'p-003',
          productName: 'Polera estampada Original',
          unitPrice: 89,
          quantity: 2,
        ),
      ],
      discount: 0,
      payments: const <SalePayment>[
        SalePayment(
          method: DemoPaymentMethods.cash,
          amount: 628,
          tendered: 700,
        ),
      ],
      cashierName: 'Carla Mamani',
    );
  }

  // Built from the seed synchronously: inside testWidgets time is simulated,
  // so awaiting the mocks' latency directly would never complete.
  Cart buildCartWithProducts() {
    Cart cart = const Cart.empty();
    for (final Product product in CatalogSeedData.products().take(3)) {
      cart = cart.addProduct(product, variant: firstAvailableVariant(product));
    }
    return cart;
  }

  testWidgets('dashboard renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      DashboardScreen(
        onStartSale: () {},
        onOpenInventory: () {},
        onOpenMore: () {},
        onOpenSalesHistory: () {},
        onOpenOrders: () {},
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<DashboardCubit>(create: (_) => injector<DashboardCubit>()),
        BlocProvider<OrdersBadgeCubit>(
          lazy: false,
          create: (_) => injector<OrdersBadgeCubit>()..load(),
        ),
      ],
    );

    expect(find.text('Ventas de hoy'), findsOneWidget);
    expect(find.text('Pedidos en línea'), findsOneWidget);
    expect(find.text('Métodos de pago'), findsOneWidget);
  });

  testWidgets('open cash drawer renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      const Scaffold(body: OpenCashSessionView()),
      providers: <AnyBlocProvider>[
        BlocProvider<CashRegisterCubit>(
          create: (_) => injector<CashRegisterCubit>()..load(),
        ),
      ],
    );

    expect(find.text('Abre la caja para empezar a vender'), findsOneWidget);
    // Sopocachi has two registers: the demo works with the open one.
    expect(find.text('Elige la caja'), findsOneWidget);
    expect(find.text('Caja 2'), findsOneWidget);
    expect(find.textContaining('Abierta por Carla Mamani'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Abrir caja'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Abrir caja'), findsOneWidget);
  });

  testWidgets('empty cart renders with its category shortcuts', (
    WidgetTester tester,
  ) async {
    await pumpScreen(
      tester,
      Scaffold(
        body: SaleView(
          onOpenCatalog: ({String? categoryId}) {},
          onCheckout: () {},
          onManageCashRegister: () {},
        ),
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<CartCubit>(create: (_) => injector<CartCubit>()),
        BlocProvider<CatalogCubit>(create: (_) => injector<CatalogCubit>()),
      ],
    );

    expect(find.text('El carrito está vacío'), findsOneWidget);
    expect(find.text('Explorar por categoría'), findsOneWidget);
  });

  testWidgets('cart with products renders', (WidgetTester tester) async {
    final CartCubit cartCubit = injector<CartCubit>();
    for (final Product product in CatalogSeedData.products().take(3)) {
      cartCubit.addProduct(product, variant: firstAvailableVariant(product));
    }

    await pumpScreen(
      tester,
      Scaffold(
        body: SaleView(
          onOpenCatalog: ({String? categoryId}) {},
          onCheckout: () {},
          onManageCashRegister: () {},
        ),
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<CartCubit>.value(value: cartCubit),
        BlocProvider<CatalogCubit>(create: (_) => injector<CatalogCubit>()),
      ],
    );

    expect(find.text('Cobrar'), findsOneWidget);
    expect(find.textContaining('Carrito'), findsOneWidget);
  });

  testWidgets('catalog search renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      ProductSearchScreen(onBack: () {}),
      providers: <AnyBlocProvider>[
        BlocProvider<CartCubit>(create: (_) => injector<CartCubit>()),
        BlocProvider<CatalogCubit>(create: (_) => injector<CatalogCubit>()),
      ],
    );

    expect(find.text('Todos'), findsOneWidget);
    expect(find.text('Zapatillas urbanas'), findsOneWidget);
  });

  testWidgets('checkout renders with the change', (WidgetTester tester) async {
    final Cart cart = buildCartWithProducts();

    await pumpScreen(
      tester,
      CheckoutScreen(onBack: () {}, onCompleted: (_) {}),
      providers: <AnyBlocProvider>[
        BlocProvider<CheckoutCubit>(
          create: (_) => injector<CheckoutCubit>(param1: cart),
        ),
      ],
    );

    expect(find.text('Total a cobrar'), findsOneWidget);
    expect(find.text('Efectivo'), findsOneWidget);
    expect(find.text('Cambio a devolver'), findsOneWidget);
  });

  testWidgets('checkout splits the payment and shows what is left', (
    WidgetTester tester,
  ) async {
    final Cart cart = buildCartWithProducts();
    await pumpScreen(
      tester,
      CheckoutScreen(onBack: () {}, onCompleted: (_) {}),
      providers: <AnyBlocProvider>[
        BlocProvider<CheckoutCubit>(
          create: (_) => injector<CheckoutCubit>(param1: cart),
        ),
      ],
    );

    await tester.tap(find.text('Agregar otro pago'));
    await tester.pumpAndSettle();
    expect(find.text('Pagos'), findsOneWidget);
    expect(find.text('Los pagos cubren el total'), findsOneWidget);

    await tester.enterText(find.widgetWithText(TextField, 'Monto').last, '1');
    await tester.pump();
    expect(find.textContaining('Falta'), findsOneWidget);

    await tester.tap(find.byTooltip('Quitar este pago').last);
    await tester.pumpAndSettle();
    expect(find.text('Cambio a devolver'), findsOneWidget);
  });

  testWidgets('checkout names the customer picked', (
    WidgetTester tester,
  ) async {
    final Cart cart = buildCartWithProducts();
    await pumpScreen(
      tester,
      CheckoutScreen(
        onBack: () {},
        onCompleted: (_) {},
        onPickCustomer: () async => const SaleCustomer(
          id: 'customer-3',
          name: 'Ferretería El Sol',
          docNumber: '1023456029',
          isNit: true,
        ),
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<CheckoutCubit>(
          create: (_) => injector<CheckoutCubit>(param1: cart),
        ),
      ],
    );

    await tester.tap(find.text('Agregar cliente (opcional)'));
    await tester.pumpAndSettle();
    expect(find.text('Ferretería El Sol'), findsOneWidget);
    expect(find.text('NIT 1023456029'), findsOneWidget);

    await tester.tap(find.byTooltip('Quitar cliente'));
    await tester.pumpAndSettle();
    expect(find.text('Agregar cliente (opcional)'), findsOneWidget);
  });

  testWidgets('customers render', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      CustomersScreen(
        onBack: () {},
        onOpenCustomer: (_) async {},
        onAddCustomer: () async {},
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<CustomersCubit>(create: (_) => injector<CustomersCubit>()),
      ],
    );

    expect(find.text('3 clientes'), findsOneWidget);
    expect(find.text('María Flores'), findsOneWidget);
    expect(find.text('En línea'), findsOneWidget);
  });

  testWidgets('customer card renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      CustomerDetailScreen(
        onBack: () {},
        onOpenSale: (_) {},
        onWhatsApp: (_) {},
        onCall: (_) {},
        onEdit: (_) async {},
        canDelete: true,
        showSales: true,
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<CustomerDetailCubit>(
          create: (_) => injector<CustomerDetailCubit>(param1: 'customer-1'),
        ),
      ],
    );

    expect(find.text('María Flores'), findsOneWidget);
    expect(find.text('Total comprado'), findsOneWidget);
    expect(find.text('CI 6543210'), findsOneWidget);
    expect(find.text('WhatsApp'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Borrar cliente'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Todavía no tiene compras.'), findsOneWidget);
  });

  testWidgets('customer form renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      CustomerFormScreen(
        onSave: (_) async =>
            const Failed<Customer>(ValidationFailure(FailureCode.invalidEmail)),
        onSaved: (_) {},
      ),
    );

    expect(find.text('Nuevo cliente'), findsOneWidget);
    expect(
      find.textContaining('Razón social', findRichText: true),
      findsOneWidget,
    );
    await tester.enterText(find.byType(TextField).first, 'María');
    await tester.pump();
    await tester.tap(find.text('Guardar cliente'));
    await tester.pumpAndSettle();
    expect(find.text('Ingresa un correo válido.'), findsOneWidget);
  });

  testWidgets('suppliers render', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      SuppliersScreen(
        onBack: () {},
        onOpenSupplier: (_) async {},
        onAddSupplier: () async {},
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<SuppliersCubit>(
          create: (_) => injector<SuppliersCubit>(param1: true),
        ),
      ],
    );

    expect(find.text('Proveedores'), findsOneWidget);
    expect(find.text('3 proveedores'), findsOneWidget);
    expect(find.text('Distribuidora Andina'), findsOneWidget);
    expect(find.byTooltip('Nuevo proveedor'), findsOneWidget);
  });

  testWidgets('supplier form and picker render', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      SupplierFormScreen(
        initial: const SupplierDraft(name: 'Distribuidora Andina'),
        onSave: (_) async => const Failed<Supplier>(
          ConflictFailure(FailureCode.supplierNameTaken),
        ),
        onSaved: (_) {},
      ),
    );

    expect(find.text('Editar proveedor'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Activo'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    await tester.tap(find.text('Guardar proveedor'));
    await tester.pumpAndSettle();
    expect(find.text('Ya hay un proveedor con ese nombre.'), findsOneWidget);

    await pumpScreen(
      tester,
      Builder(
        builder: (BuildContext context) => Scaffold(
          body: Center(
            child: TextButton(
              onPressed: () => SupplierPickerSheet.show(
                context,
                createCubit: () => injector<SuppliersCubit>(param1: false),
                onCreate: (_) async => null,
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text('Importadora Illimani'), findsOneWidget);
    expect(find.text('Nuevo proveedor'), findsOneWidget);
  });

  testWidgets('reorder renders by supplier, and the minimum sheet', (
    WidgetTester tester,
  ) async {
    await pumpScreen(
      tester,
      ReorderScreen(onBack: () {}, onCreateOrder: (_) async {}),
      providers: <AnyBlocProvider>[
        BlocProvider<ReorderCubit>(create: (_) => injector<ReorderCubit>()),
      ],
    );
    expect(find.text('Reponer stock'), findsOneWidget);
    expect(find.text('Importadora Illimani'), findsOneWidget);
    expect(find.text('Billetera de cuero'), findsOneWidget);
    expect(find.text('Quedan 1 · mínimo por defecto 5'), findsWidgets);
    expect(find.text('Crear orden'), findsWidgets);

    final Product withVariants = CatalogSeedData.products().firstWhere(
      (Product product) => product.variants.length >= 3,
    );
    await pumpScreen(
      tester,
      Builder(
        builder: (BuildContext context) => Scaffold(
          body: Center(
            child: TextButton(
              onPressed: () => MinStockSheet.show(
                context,
                product: withVariants,
                threshold: 5,
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pumpAndSettle();
    expect(find.text('Stock mínimo'), findsOneWidget);
    expect(find.text('Guardar mínimo'), findsOneWidget);
    expect(find.text(withVariants.variants.first.label), findsOneWidget);
  });

  testWidgets('purchases render', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      PurchasesScreen(
        onBack: () {},
        onOpenOrder: (_) async {},
        onNewOrder: () async {},
        onOpenSupplier: (_) async {},
        onAddSupplier: () async {},
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<PurchaseOrdersCubit>(
          create: (_) => injector<PurchaseOrdersCubit>(),
        ),
        BlocProvider<PayablesCubit>(create: (_) => injector<PayablesCubit>()),
        BlocProvider<SuppliersCubit>(
          create: (_) => injector<SuppliersCubit>(param1: true),
        ),
      ],
    );

    expect(find.text('Compras'), findsOneWidget);
    expect(find.text('Por recibir'), findsOneWidget);
    expect(find.text('Importadora Illimani'), findsOneWidget);
    expect(find.text('Recibida en parte'), findsOneWidget);
    expect(find.text('Nueva orden'), findsOneWidget);

    await tester.tap(find.text('Por pagar'));
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text('Total por pagar'), findsOneWidget);
    expect(find.text('Por proveedor'), findsOneWidget);
    expect(find.textContaining('vencido'), findsWidgets);

    await tester.tap(find.text('Proveedores'));
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text('Lácteos del Valle'), findsOneWidget);
  });

  testWidgets('purchase form renders new and as a draft', (
    WidgetTester tester,
  ) async {
    await pumpScreen(
      tester,
      PurchaseFormScreen(
        canConfirm: true,
        onClose: () {},
        onSaved: (_) {},
        onPickSupplier: (_) async => (id: 'supplier-2', name: 'Importadora'),
        onScan: () async => null,
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<PurchaseFormCubit>(
          create: (_) => injector<PurchaseFormCubit>(),
        ),
      ],
    );
    expect(find.text('Nueva orden de compra'), findsOneWidget);
    expect(find.text('Sin productos'), findsOneWidget);
    await tester.tap(find.text('Elegir proveedor'));
    await tester.pumpAndSettle();
    expect(find.text('Importadora'), findsOneWidget);

    await pumpScreen(
      tester,
      PurchaseFormScreen(
        canConfirm: true,
        onClose: () {},
        onSaved: (_) {},
        onPickSupplier: (_) async => null,
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<PurchaseFormCubit>(
          key: const ValueKey<String>('purchase-seed-3'),
          create: (_) => injector<PurchaseFormCubit>(param1: 'purchase-seed-3'),
        ),
      ],
    );
    expect(find.text('Editar OC-0003'), findsOneWidget);
    expect(find.text('Chompa de lana'), findsOneWidget);
    expect(find.text('Guardar y confirmar'), findsOneWidget);
  });

  testWidgets('purchase detail renders each status', (
    WidgetTester tester,
  ) async {
    Future<void> detail(String id) => pumpScreen(
      tester,
      PurchaseDetailScreen(
        onBack: () {},
        onEdit: (_) async {},
        onReceive: (_) async {},
        openCashSessionId: () => 'open-session',
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<PurchaseDetailCubit>(
          key: ValueKey<String>(id),
          create: (_) => injector<PurchaseDetailCubit>(param1: id),
        ),
      ],
    );

    await detail('purchase-seed-1');
    expect(find.text('OC-0001'), findsOneWidget);
    expect(find.text('6 de 12 recibidas · Bs 38,00 c/u'), findsOneWidget);
    expect(find.text('Recibir mercadería'), findsOneWidget);
    expect(find.text('Cerrar con pendientes'), findsOneWidget);
    expect(find.text('Pago parcial'), findsOneWidget);
    await tester.scrollUntilVisible(
      find.text('Recepciones'),
      200,
      scrollable: find.byType(Scrollable).first,
    );
    expect(find.text('Pagos'), findsOneWidget);
    expect(find.text('Ref. QR-20431'), findsOneWidget);

    await tester.tap(find.text('Registrar pago'));
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text('Método de pago'), findsOneWidget);
    expect(find.text('OC-0001 · saldo Bs 536,00'), findsOneWidget);
    await tester.tap(find.widgetWithText(ChoiceChip, 'Efectivo'));
    await tester.pumpAndSettle();
    expect(find.text('Pagar desde caja'), findsOneWidget);

    await detail('purchase-seed-2');
    expect(find.text('Confirmada'), findsOneWidget);
    expect(find.text('Cancelar orden'), findsOneWidget);
    expect(find.byTooltip('Enviar al proveedor'), findsOneWidget);

    await detail('purchase-seed-3');
    expect(find.text('Borrador'), findsOneWidget);
    expect(find.text('Confirmar orden'), findsOneWidget);
    expect(find.text('Editar'), findsOneWidget);
  });

  testWidgets('receiving a purchase renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      ReceivePurchaseScreen(onClose: () {}, onSaved: (_) {}),
      providers: <AnyBlocProvider>[
        BlocProvider<ReceivePurchaseCubit>(
          create: (_) =>
              injector<ReceivePurchaseCubit>(param1: 'purchase-seed-1'),
        ),
      ],
    );

    expect(find.text('Recibir mercadería'), findsOneWidget);
    expect(find.text('Faltan 6 unidades'), findsOneWidget);
    expect(find.text('Recibir 6 unidades'), findsOneWidget);
  });

  testWidgets('role form and detail render', (WidgetTester tester) async {
    final TeamCubit team = injector<TeamCubit>();
    await tester.runAsync(team.load);
    await team.loadCatalog();
    addTearDown(team.close);

    await pumpScreen(
      tester,
      const RoleFormScreen(),
      providers: <AnyBlocProvider>[BlocProvider<TeamCubit>.value(value: team)],
    );
    expect(find.text('Nuevo rol'), findsOneWidget);
    expect(
      find.textContaining('Copiar permisos de', findRichText: true),
      findsOneWidget,
    );

    await pumpScreen(
      tester,
      const RoleDetailScreen(roleId: 'role-cashier'),
      providers: <AnyBlocProvider>[BlocProvider<TeamCubit>.value(value: team)],
    );
    expect(find.text('Cajero / Vendedor'), findsOneWidget);
    expect(find.text('Lucía Condori'), findsOneWidget);
  });

  testWidgets('quick switch, lock screen and "Mi PIN" render', (
    WidgetTester tester,
  ) async {
    await pumpScreen(
      tester,
      LockScreen(onSwitched: (_) {}, onSignInWithEmail: () {}),
      providers: <AnyBlocProvider>[
        BlocProvider<QuickSwitchCubit>(
          create: (_) => injector<QuickSwitchCubit>()..load(),
        ),
      ],
    );
    expect(find.text('Celular bloqueado'), findsOneWidget);
    expect(find.text('Lucía Condori'), findsOneWidget);

    await tester.tap(find.text('Lucía Condori'));
    await tester.pumpAndSettle();
    expect(find.text('PIN de Lucía Condori'), findsOneWidget);
    for (final String digit in <String>['2', '5', '8']) {
      await tester.tap(find.text(digit));
    }
    await tester.pumpAndSettle();

    await pumpScreen(
      tester,
      Builder(
        builder: (BuildContext context) => Scaffold(
          body: Center(
            child: TextButton(
              onPressed: () => QuickSwitchSheet.show(
                context,
                createCubit: () => injector<QuickSwitchCubit>(),
                onSwitched: (_) {},
                onSignInWithEmail: () {},
              ),
              child: const Text('open'),
            ),
          ),
        ),
      ),
    );
    await tester.tap(find.text('open'));
    await tester.pump(const Duration(seconds: 2));
    await tester.pumpAndSettle();
    expect(find.text('¿Quién usa el celular?'), findsOneWidget);
    expect(find.text('Jorge Quispe'), findsOneWidget);

    await pumpScreen(
      tester,
      SetPinScreen(
        hasPin: true,
        onSave: (_) async => const Success<void>(null),
        onSaved: () {},
        onBack: () {},
      ),
    );
    expect(find.text('Cambia tu PIN'), findsOneWidget);
    expect(find.text('Guardar PIN'), findsOneWidget);
  });

  testWidgets('activity renders by day with its filters', (
    WidgetTester tester,
  ) async {
    await pumpScreen(
      tester,
      ActivityScreen(onBack: () {}),
      providers: <AnyBlocProvider>[
        BlocProvider<ActivityCubit>(create: (_) => injector<ActivityCubit>()),
      ],
    );
    expect(find.text('Actividad'), findsOneWidget);
    expect(find.text('HOY'), findsOneWidget);
    expect(find.text('Jorge Quispe anuló una venta'), findsOneWidget);

    await tester.tap(find.text('Jorge Quispe anuló una venta'));
    await tester.pumpAndSettle();
    expect(find.text('Cobró dos veces'), findsWidgets);
    await tester.tapAt(const Offset(20, 20));
    await tester.pumpAndSettle();

    await tester.ensureVisible(find.widgetWithText(ChoiceChip, 'Equipo'));
    await tester.pumpAndSettle();
    await tester.tap(find.widgetWithText(ChoiceChip, 'Equipo'));
    await tester.pump(const Duration(seconds: 1));
    await tester.pumpAndSettle();
    expect(find.text('Jorge Quispe anuló una venta'), findsNothing);
    expect(
      find.text('Carla Mamani cambió los permisos de un rol'),
      findsOneWidget,
    );
  });

  testWidgets('sale completed renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      SaleCompletedScreen(
        sale: buildSale(),
        onNewSale: () {},
        onGoHome: () {},
        onOpenReceipt: () {},
      ),
    );

    expect(find.text('Venta registrada'), findsOneWidget);
    expect(find.text('Comprobante'), findsOneWidget);
  });

  testWidgets('receipt renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      ReceiptScreen(
        receipt: Receipt(sale: buildSale()),
        onBack: () {},
      ),
    );

    expect(find.text('TOTAL'), findsOneWidget);
    expect(find.text('¡Gracias por tu compra!'), findsOneWidget);
  });

  testWidgets('close cash drawer renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      CloseCashSessionScreen(
        onClosed: () {},
        onBack: () {},
        onOpenSales: () {},
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<CashCloseCubit>(create: (_) => injector<CashCloseCubit>()),
      ],
    );

    expect(find.text('Cerrar caja'), findsOneWidget);
    expect(find.text('Efectivo esperado'), findsOneWidget);
  });

  testWidgets('inventory renders', (WidgetTester tester) async {
    await pumpScreen(
      tester,
      InventoryScreen(
        onCreateProduct: () {},
        onOpenProduct: (_) {},
        onManageCategories: () {},
      ),
      providers: <AnyBlocProvider>[
        BlocProvider<CatalogCubit>(create: (_) => injector<CatalogCubit>()),
      ],
    );

    expect(find.text('Inventario'), findsOneWidget);
    expect(find.text('Crear producto'), findsOneWidget);
  });

  testWidgets('product form renders and removes the photo background', (
    WidgetTester tester,
  ) async {
    final ProductFormCubit formCubit = injector<ProductFormCubit>();

    await pumpScreen(
      tester,
      ProductFormScreen(onClose: () {}, onSaved: (_) {}, onAdjustPhoto: () {}),
      providers: <AnyBlocProvider>[
        BlocProvider<ProductFormCubit>.value(value: formCubit),
      ],
    );

    expect(find.text('Nuevo producto'), findsOneWidget);
    expect(find.text('Quitar fondo'), findsOneWidget);

    await tester.runAsync(() => formCubit.capturePhoto(PhotoSource.camera));
    await tester.pumpAndSettle();

    expect(find.text('Fondo quitado'), findsOneWidget);
  });

  testWidgets('background removal renders', (WidgetTester tester) async {
    final ProductFormCubit formCubit = injector<ProductFormCubit>();
    await tester.runAsync(() => formCubit.capturePhoto(PhotoSource.camera));

    await pumpScreen(
      tester,
      BackgroundRemovalScreen(onDone: () {}),
      providers: <AnyBlocProvider>[
        BlocProvider<ProductFormCubit>.value(value: formCubit),
      ],
    );

    expect(find.text('Sin fondo'), findsOneWidget);
    expect(find.text('Usar foto'), findsOneWidget);
  });

  group('registration flow', () {
    testWidgets('step 1 renders', (WidgetTester tester) async {
      await pumpScreen(
        tester,
        RegisterAccountScreen(
          onBack: () {},
          onAccountReady: () {},
          onSignIn: () {},
        ),
        providers: <AnyBlocProvider>[
          BlocProvider<RegistrationCubit>(
            create: (_) => injector<RegistrationCubit>(),
          ),
        ],
      );

      expect(find.text('Crea tu cuenta'), findsOneWidget);
      expect(
        find.textContaining('Paso 1 de 3', findRichText: true),
        findsOneWidget,
      );
    });

    testWidgets('step 3 renders', (WidgetTester tester) async {
      await pumpScreen(
        tester,
        BusinessProfileScreen(onBack: () {}, onSaved: () {}),
        providers: <AnyBlocProvider>[
          BlocProvider<RegistrationCubit>(
            create: (_) => injector<RegistrationCubit>(),
          ),
        ],
      );

      expect(find.text('Sobre tu negocio'), findsOneWidget);
      expect(find.text('Ropa y calzado'), findsOneWidget);
    });

    testWidgets('step 4 renders', (WidgetTester tester) async {
      await pumpScreen(
        tester,
        SalesSetupScreen(onBack: () {}, onCompleted: () {}),
        providers: <AnyBlocProvider>[
          BlocProvider<RegistrationCubit>(
            create: (_) => injector<RegistrationCubit>(),
          ),
        ],
      );

      expect(find.text('Últimos detalles'), findsOneWidget);
      expect(find.text('Terminar registro'), findsOneWidget);
    });

    testWidgets('business ready renders', (WidgetTester tester) async {
      await pumpScreen(
        tester,
        BusinessReadyScreen(
          onCreateProduct: () {},
          onOpenCashRegister: () {},
          onGoHome: () {},
        ),
        providers: <AnyBlocProvider>[
          BlocProvider<RegistrationCubit>(
            create: (_) => injector<RegistrationCubit>(),
          ),
        ],
      );

      expect(find.text('Primeros pasos'), findsOneWidget);
      expect(find.text('Agregar mi primer producto'), findsOneWidget);
    });
  });
}
