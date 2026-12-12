import 'dart:async';

import 'package:get_it/get_it.dart';

import '../../core/config/firebase_config.dart';
import '../../core/l10n/l10n.dart';
import '../../core/network/api_client.dart';
import '../../core/network/api_config.dart';
import '../../core/network/api_session.dart';
import '../../core/network/realtime_client.dart';
import '../../core/network/token_store.dart';
import '../../core/services/device_info.dart';
import '../../core/services/external_launcher.dart';
import '../../core/services/push_service.dart';
import '../../features/account/domain/usecases/pick_business_logo.dart';
import '../../features/account/presentation/cubit/business_settings_cubit.dart';
import '../../features/account/presentation/cubit/sign_out_cubit.dart';
import '../../features/activity/data/activity_repositories.dart';
import '../../features/activity/domain/activity.dart';
import '../../features/activity/presentation/activity_cubit.dart';
import '../../features/auth/data/api/api_auth_repository.dart';
import '../../features/auth/data/api/api_session_store.dart';
import '../../features/auth/data/datasources/in_memory_session_store.dart';
import '../../features/auth/data/repositories/mock_auth_repository.dart';
import '../../features/auth/domain/entities/business_profile.dart';
import '../../features/auth/domain/repositories/auth_repository.dart';
import '../../features/auth/domain/repositories/session_repository.dart';
import '../../features/auth/domain/usecases/account_usecases.dart';
import '../../features/auth/domain/usecases/context_usecases.dart';
import '../../features/auth/domain/usecases/get_session_info.dart';
import '../../features/auth/domain/usecases/save_business_profile.dart';
import '../../features/auth/domain/usecases/sign_in_with_email.dart';
import '../../features/auth/domain/usecases/sign_out.dart';
import '../../features/auth/presentation/cubit/change_password_cubit.dart';
import '../../features/auth/presentation/cubit/context_selector_cubit.dart';
import '../../features/auth/presentation/cubit/registration_cubit.dart';
import '../../features/auth/presentation/cubit/session_cubit.dart';
import '../../features/auth/presentation/cubit/sign_in_cubit.dart';
import '../../features/business_rules/data/business_rules_repositories.dart';
import '../../features/business_rules/domain/business_rules.dart';
import '../../features/business_rules/presentation/business_rules_cubit.dart';
import '../../features/cash_register/data/api/remote_cash_register_repository.dart';
import '../../features/cash_register/data/datasources/cash_register_data_source.dart';
import '../../features/cash_register/data/datasources/in_memory_cash_register_data_source.dart';
import '../../features/cash_register/data/repositories/cash_register_repository_impl.dart';
import '../../features/cash_register/domain/repositories/cash_register_repository.dart';
import '../../features/cash_register/domain/usecases/cash_movement_usecases.dart';
import '../../features/cash_register/domain/usecases/cash_register_usecases.dart';
import '../../features/cash_register/domain/usecases/close_cash_session.dart';
import '../../features/cash_register/domain/usecases/get_cash_close_summary.dart';
import '../../features/cash_register/domain/usecases/get_current_cash_session.dart';
import '../../features/cash_register/domain/usecases/open_cash_session.dart';
import '../../features/cash_register/presentation/cubit/cash_close_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_movements_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_register_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_registers_cubit.dart';
import '../../features/cash_register/presentation/cubit/cash_sessions_cubit.dart';
import '../../features/catalog/data/api/remote_product_repository.dart';
import '../../features/catalog/data/datasources/in_memory_product_data_source.dart';
import '../../features/catalog/data/datasources/product_data_source.dart';
import '../../features/catalog/data/repositories/product_repository_impl.dart';
import '../../features/catalog/data/services/demo_photo_capturer.dart';
import '../../features/catalog/data/services/image_picker_photo_capturer.dart';
import '../../features/catalog/data/services/mock_image_background_remover.dart';
import '../../features/catalog/data/services/on_device_background_remover.dart';
import '../../features/catalog/domain/repositories/product_repository.dart';
import '../../features/catalog/domain/services/image_background_remover.dart';
import '../../features/catalog/domain/services/photo_capturer.dart';
import '../../features/catalog/domain/usecases/capture_product_photo.dart';
import '../../features/catalog/domain/usecases/create_product.dart';
import '../../features/catalog/domain/usecases/find_product_by_code.dart';
import '../../features/catalog/domain/usecases/get_categories.dart';
import '../../features/catalog/domain/usecases/get_low_stock_products.dart';
import '../../features/catalog/domain/usecases/get_product.dart';
import '../../features/catalog/domain/usecases/get_products.dart';
import '../../features/catalog/domain/usecases/manage_categories.dart';
import '../../features/catalog/domain/usecases/product_admin_usecases.dart';
import '../../features/catalog/domain/usecases/remove_photo_background.dart';
import '../../features/catalog/domain/usecases/suggest_sku.dart';
import '../../features/catalog/domain/usecases/update_product.dart';
import '../../features/catalog/presentation/cubit/catalog_cubit.dart';
import '../../features/catalog/presentation/cubit/categories_cubit.dart';
import '../../features/catalog/presentation/cubit/product_detail_cubit.dart';
import '../../features/catalog/presentation/cubit/product_form_cubit.dart';
import '../../features/catalog/presentation/scanner/barcode_camera.dart';
import '../../features/catalog/presentation/scanner/demo_barcode_camera.dart';
import '../../features/catalog/presentation/scanner/mobile_scanner_camera.dart';
import '../../features/customers/data/customer_repositories.dart';
import '../../features/customers/domain/customers.dart';
import '../../features/customers/presentation/customer_detail_cubit.dart';
import '../../features/customers/presentation/customers_cubit.dart';
import '../../features/dashboard/domain/usecases/get_dashboard_snapshot.dart';
import '../../features/dashboard/presentation/cubit/dashboard_cubit.dart';
import '../../features/inventory/data/api/remote_inventory_repository.dart';
import '../../features/inventory/data/datasources/in_memory_inventory_data_source.dart';
import '../../features/inventory/data/repositories/inventory_repository_impl.dart';
import '../../features/inventory/data/stock_alerts_repositories.dart';
import '../../features/inventory/domain/repositories/inventory_repository.dart';
import '../../features/inventory/domain/stock_alerts.dart';
import '../../features/inventory/domain/usecases/stock_usecases.dart';
import '../../features/inventory/presentation/cubit/adjust_stock_cubit.dart';
import '../../features/inventory/presentation/cubit/receive_stock_cubit.dart';
import '../../features/inventory/presentation/cubit/reorder_cubit.dart';
import '../../features/inventory/presentation/cubit/stock_movements_cubit.dart';
import '../../features/notifications/data/notification_repositories.dart';
import '../../features/notifications/domain/notifications.dart';
import '../../features/notifications/presentation/notifications_cubit.dart';
import '../../features/online_store/data/remote_store_settings_repository.dart';
import '../../features/online_store/data/store_poster_services.dart';
import '../../features/online_store/data/store_settings_repository_impl.dart';
import '../../features/online_store/domain/repositories/store_settings_repository.dart';
import '../../features/online_store/domain/services/store_poster_service.dart';
import '../../features/online_store/domain/usecases/store_settings_usecases.dart';
import '../../features/online_store/presentation/cubit/online_store_cubit.dart';
import '../../features/orders/data/datasources/in_memory_order_data_source.dart';
import '../../features/orders/data/remote_order_repository.dart';
import '../../features/orders/data/repositories/order_repository_impl.dart';
import '../../features/orders/domain/repositories/order_repository.dart';
import '../../features/orders/domain/usecases/import_order.dart';
import '../../features/orders/domain/usecases/order_usecases.dart';
import '../../features/orders/presentation/cubit/import_order_cubit.dart';
import '../../features/orders/presentation/cubit/order_detail_cubit.dart';
import '../../features/orders/presentation/cubit/orders_badge_cubit.dart';
import '../../features/orders/presentation/cubit/orders_inbox_cubit.dart';
import '../../features/payment_methods/data/in_memory_payment_method_repository.dart';
import '../../features/payment_methods/data/remote_payment_method_repository.dart';
import '../../features/payment_methods/domain/repositories/payment_method_repository.dart';
import '../../features/payment_methods/domain/usecases/payment_method_usecases.dart';
import '../../features/payment_methods/presentation/cubit/payment_methods_cubit.dart';
import '../../features/purchases/data/purchase_order_repositories.dart';
import '../../features/purchases/data/supplier_repositories.dart';
import '../../features/purchases/domain/purchase_orders.dart';
import '../../features/purchases/domain/suppliers.dart';
import '../../features/purchases/presentation/payables_cubit.dart';
import '../../features/purchases/presentation/purchase_detail_cubit.dart';
import '../../features/purchases/presentation/purchase_form_cubit.dart';
import '../../features/purchases/presentation/purchase_orders_cubit.dart';
import '../../features/purchases/presentation/suppliers_cubit.dart';
import '../../features/quick_switch/data/device_lock_store.dart';
import '../../features/quick_switch/data/quick_switch_repositories.dart';
import '../../features/quick_switch/domain/quick_switch.dart';
import '../../features/quick_switch/presentation/device_lock.dart';
import '../../features/quick_switch/presentation/quick_switch_cubit.dart';
import '../../features/sales/data/api/remote_sales_repository.dart';
import '../../features/sales/data/datasources/in_memory_sales_data_source.dart';
import '../../features/sales/data/datasources/sales_data_source.dart';
import '../../features/sales/data/repositories/sales_repository_impl.dart';
import '../../features/sales/data/services/bluetooth_receipt_printer.dart';
import '../../features/sales/data/services/demo_receipt_services.dart';
import '../../features/sales/data/services/device_receipt_sharer.dart';
import '../../features/sales/data/services/escpos_receipt_encoder.dart';
import '../../features/sales/data/services/receipt_document_renderer.dart';
import '../../features/sales/data/services/receipt_text_builder.dart';
import '../../features/sales/domain/entities/cart.dart';
import '../../features/sales/domain/repositories/sales_repository.dart';
import '../../features/sales/domain/services/receipt_printer.dart';
import '../../features/sales/domain/services/receipt_sharer.dart';
import '../../features/sales/domain/usecases/cancel_and_return.dart';
import '../../features/sales/domain/usecases/get_daily_sales_summary.dart';
import '../../features/sales/domain/usecases/get_paired_printers.dart';
import '../../features/sales/domain/usecases/get_sales.dart';
import '../../features/sales/domain/usecases/print_receipt.dart';
import '../../features/sales/domain/usecases/register_sale.dart';
import '../../features/sales/domain/usecases/share_receipt.dart';
import '../../features/sales/presentation/cubit/cart_cubit.dart';
import '../../features/sales/presentation/cubit/checkout_cubit.dart';
import '../../features/sales/presentation/cubit/print_receipt_cubit.dart';
import '../../features/sales/presentation/cubit/return_sale_cubit.dart';
import '../../features/sales/presentation/cubit/sale_detail_cubit.dart';
import '../../features/sales/presentation/cubit/sales_history_cubit.dart';
import '../../features/sales/presentation/cubit/share_receipt_cubit.dart';
import '../../features/team/data/team_repositories.dart';
import '../../features/team/domain/team.dart';
import '../../features/team/presentation/team_cubit.dart';
import '../../features/transfers/data/api/remote_transfer_repository.dart';
import '../../features/transfers/data/repositories/in_memory_transfer_repository.dart';
import '../../features/transfers/domain/repositories/transfer_repository.dart';
import '../../features/transfers/domain/usecases/transfer_usecases.dart';
import '../../features/transfers/presentation/cubit/transfer_detail_cubit.dart';
import '../../features/transfers/presentation/cubit/transfer_form_cubit.dart';
import '../../features/transfers/presentation/cubit/transfers_cubit.dart';

/// Service locator of the app.
final GetIt injector = GetIt.instance;

/// Which implementation of the device services (camera, background
/// removal, printer, sharing) the app uses.
enum DeviceServices {
  /// Real plugins. Android and iOS.
  native,

  /// Stand-ins that need no hardware. Tests, desktop and web.
  demo,
}

/// Where the data lives.
enum DataMode {
  /// In-memory demo data (tests, demos, no backend).
  mock,

  /// The Cumavi backend (`--dart-define=CUMAVI_API_URL=...`).
  api;

  /// `api` when the build has an API URL.
  static DataMode get fromEnvironment =>
      ApiConfig.isEnabled ? DataMode.api : DataMode.mock;
}

/// Registers every dependency.
///
/// Data sources are singletons because the mocks hold the state a backend
/// would hold; use cases are stateless singletons; cubits are factories,
/// except the ones that must survive navigation ([CartCubit],
/// [CashRegisterCubit]...). In [DataMode.api] the data sources talk to the
/// backend instead; the domain and the screens are the same.
void configureDependencies({
  DeviceServices deviceServices = DeviceServices.native,
  DataMode dataMode = DataMode.mock,
  TokenStore? tokenStore,
}) {
  _registerLocalizations();
  if (dataMode == DataMode.api) {
    _registerApi(tokenStore ?? SecureTokenStore());
  }
  _registerDataSources(dataMode);
  _registerDeviceServices(deviceServices);
  _registerRepositories(dataMode);
  _registerUseCases();
  _registerCubits();
}

/// Texts produced away from the widget tree (printed and shared receipts).
void _registerLocalizations() {
  injector
    ..registerLazySingleton<AppLocalizations>(
      () => lookupAppLocalizations(AppLocale.bolivianSpanish),
    )
    ..registerLazySingleton<ReceiptTextBuilder>(
      () => ReceiptTextBuilder(injector<AppLocalizations>()),
    );
}

/// Session (tokens in secure storage) and HTTP client of the API.
void _registerApi(TokenStore tokenStore) {
  injector
    ..registerLazySingleton<ApiSession>(
      () => ApiSession(baseUrl: ApiConfig.baseUrl, store: tokenStore),
    )
    ..registerLazySingleton<ApiClient>(
      () => ApiClient(
        baseUrl: ApiConfig.baseUrl,
        session: injector<ApiSession>(),
      ),
    )
    ..registerLazySingleton<RealtimeClient>(
      () => RealtimeClient(
        baseUrl: ApiConfig.baseUrl,
        session: injector<ApiSession>(),
      ),
      dispose: (RealtimeClient client) => client.dispose(),
    );
}

void _registerDataSources(DataMode dataMode) {
  if (dataMode == DataMode.api) {
    injector.registerLazySingleton<SessionRepository>(
      () => ApiSessionStore(injector<ApiSession>()),
    );
  } else {
    injector.registerLazySingleton<SessionRepository>(InMemorySessionStore.new);
  }
  injector
    ..registerLazySingleton<InMemoryProductDataSource>(
      InMemoryProductDataSource.new,
    )
    ..registerLazySingleton<ProductDataSource>(
      () => injector<InMemoryProductDataSource>(),
    )
    ..registerLazySingleton<InventoryDataSource>(
      () => InMemoryInventoryDataSource(
        products: injector<InMemoryProductDataSource>(),
      ),
    )
    ..registerLazySingleton<SalesDataSource>(InMemorySalesDataSource.new)
    ..registerLazySingleton<InMemoryOrderDataSource>(
      InMemoryOrderDataSource.new,
    )
    ..registerLazySingleton<OrderDataSource>(
      () => injector<InMemoryOrderDataSource>(),
    )
    ..registerLazySingleton<CashRegisterDataSource>(
      InMemoryCashRegisterDataSource.new,
    );
}

void _registerDeviceServices(DeviceServices deviceServices) {
  switch (deviceServices) {
    case DeviceServices.native:
      injector
        ..registerLazySingleton<PhotoCapturer>(ImagePickerPhotoCapturer.new)
        ..registerLazySingleton<ImageBackgroundRemover>(
          OnDeviceBackgroundRemover.new,
        )
        ..registerLazySingleton<ReceiptPrinter>(
          () => BluetoothReceiptPrinter(
            encoder: EscPosReceiptEncoder(injector<AppLocalizations>()),
          ),
        )
        ..registerLazySingleton<ReceiptSharer>(
          () => DeviceReceiptSharer(
            renderer: ReceiptDocumentRenderer(injector<AppLocalizations>()),
            textBuilder: injector<ReceiptTextBuilder>(),
          ),
        )
        ..registerLazySingleton<BarcodeCamera>(MobileScannerCamera.new)
        ..registerLazySingleton<ExternalLauncher>(DeviceExternalLauncher.new)
        ..registerLazySingleton<StorePosterService>(
          () => PdfStorePosterService(injector<AppLocalizations>()),
        )
        ..registerLazySingleton<DeviceInfoProvider>(
          StoredDeviceInfoProvider.new,
        )
        ..registerLazySingleton<DeviceLockStore>(SecureDeviceLockStore.new)
        // Push only with a Firebase project (`--dart-define`).
        ..registerLazySingleton<PushService>(
          () => FirebaseConfig.isConfigured
              ? FirebasePushService()
              : const DisabledPushService(),
        );
    case DeviceServices.demo:
      injector
        ..registerLazySingleton<PhotoCapturer>(DemoPhotoCapturer.new)
        ..registerLazySingleton<ImageBackgroundRemover>(
          MockImageBackgroundRemover.new,
        )
        ..registerLazySingleton<ReceiptPrinter>(DemoReceiptPrinter.new)
        ..registerLazySingleton<ReceiptSharer>(DemoReceiptSharer.new)
        ..registerLazySingleton<BarcodeCamera>(DemoBarcodeCamera.new)
        ..registerLazySingleton<ExternalLauncher>(DemoExternalLauncher.new)
        ..registerLazySingleton<StorePosterService>(DemoStorePosterService.new)
        ..registerLazySingleton<DeviceInfoProvider>(
          () => const FixedDeviceInfoProvider(
            DeviceInfo(installationId: 'demo-device', platform: 'android'),
          ),
        )
        ..registerLazySingleton<DeviceLockStore>(InMemoryDeviceLockStore.new)
        ..registerLazySingleton<PushService>(DisabledPushService.new);
  }
}

void _registerRepositories(DataMode dataMode) {
  if (dataMode != DataMode.api) {
    // The demo's own ways to get orders (new one, WhatsApp link).
    injector.registerLazySingleton<DemoOrderSimulator>(
      () => InMemoryDemoOrderSimulator(injector<InMemoryOrderDataSource>()),
    );
  }
  if (dataMode == DataMode.api) {
    injector.registerLazySingleton<AuthRepository>(
      () => ApiAuthRepository(
        client: injector<ApiClient>(),
        session: injector<ApiSession>(),
        store: injector<SessionRepository>() as ApiSessionStore,
        deviceInfo: injector<DeviceInfoProvider>(),
        push: injector<PushService>(),
      ),
    );
  } else {
    injector.registerLazySingleton<AuthRepository>(
      () => MockAuthRepository(
        sessionRepository: injector<SessionRepository>(),
        productRepository: injector<ProductRepository>(),
      ),
    );
  }
  injector
    ..registerLazySingleton<ProductRepository>(
      () => dataMode == DataMode.api
          ? RemoteProductRepository(
              client: injector<ApiClient>(),
              session: injector<SessionRepository>(),
            )
          : ProductRepositoryImpl(
              injector<ProductDataSource>(),
              recordInitialStock: (drafts) =>
                  injector<InventoryRepository>().recordMovements(drafts),
            ),
    )
    ..registerLazySingleton<OrderRepository>(
      () => dataMode == DataMode.api
          ? RemoteOrderRepository(
              client: injector<ApiClient>(),
              session: injector<ApiSession>(),
              realtime: injector<RealtimeClient>(),
            )
          : OrderRepositoryImpl(
              dataSource: injector<OrderDataSource>(),
              sessionRepository: injector<SessionRepository>(),
              salesRepository: injector<SalesRepository>(),
            ),
    )
    ..registerLazySingleton<NotificationRepository>(
      () => dataMode == DataMode.api
          ? RemoteNotificationRepository(client: injector<ApiClient>())
          : InMemoryNotificationRepository(),
    )
    ..registerLazySingleton<DeviceRepository>(
      () => dataMode == DataMode.api
          ? RemoteDeviceRepository(client: injector<ApiClient>())
          : const NoDeviceRepository(),
    )
    ..registerLazySingleton<StoreSettingsRepository>(
      () => dataMode == DataMode.api
          ? RemoteStoreSettingsRepository(client: injector<ApiClient>())
          : InMemoryStoreSettingsRepository(
              sessionRepository: injector<SessionRepository>(),
            ),
    )
    ..registerLazySingleton<InventoryRepository>(
      () => dataMode == DataMode.api
          ? RemoteInventoryRepository(client: injector<ApiClient>())
          : InventoryRepositoryImpl(
              dataSource: injector<InventoryDataSource>(),
              sessionRepository: injector<SessionRepository>(),
            ),
    )
    ..registerLazySingleton<CustomerRepository>(
      () => dataMode == DataMode.api
          ? RemoteCustomerRepository(client: injector<ApiClient>())
          : InMemoryCustomerRepository(sales: injector<SalesDataSource>()),
    )
    ..registerLazySingleton<SupplierRepository>(
      () => dataMode == DataMode.api
          ? RemoteSupplierRepository(client: injector<ApiClient>())
          : InMemorySupplierRepository(),
    )
    ..registerLazySingleton<PurchaseOrderRepository>(
      () => dataMode == DataMode.api
          ? RemotePurchaseOrderRepository(client: injector<ApiClient>())
          : InMemoryPurchaseOrderRepository(
              session: injector<SessionRepository>(),
              suppliers: injector<SupplierRepository>(),
              inventory: injector<InventoryRepository>(),
              cash: injector<CashRegisterRepository>(),
            ),
    )
    ..registerLazySingleton<StockAlertsRepository>(
      () => dataMode == DataMode.api
          ? RemoteStockAlertsRepository(client: injector<ApiClient>())
          : InMemoryStockAlertsRepository(
              products: injector<InMemoryProductDataSource>(),
              session: injector<SessionRepository>(),
              purchases:
                  injector<PurchaseOrderRepository>()
                      as InMemoryPurchaseOrderRepository,
            ),
    )
    ..registerLazySingleton<TeamRepository>(
      () => dataMode == DataMode.api
          ? RemoteTeamRepository(client: injector<ApiClient>())
          : InMemoryTeamRepository(session: injector<SessionRepository>()),
    )
    ..registerLazySingleton<QuickSwitchRepository>(
      () => dataMode == DataMode.api
          ? RemoteQuickSwitchRepository(
              client: injector<ApiClient>(),
              session: injector<ApiSession>(),
              store: injector<SessionRepository>(),
              deviceInfo: injector<DeviceInfoProvider>(),
              push: injector<PushService>(),
            )
          : InMemoryQuickSwitchRepository(
              session: injector<SessionRepository>() as InMemorySessionStore,
              team: injector<TeamRepository>(),
            ),
    )
    ..registerLazySingleton<ActivityRepository>(
      () => dataMode == DataMode.api
          ? RemoteActivityRepository(injector<ApiClient>())
          : InMemoryActivityRepository(),
    )
    ..registerLazySingleton<DeviceLock>(
      () => DeviceLock(injector<DeviceLockStore>()),
    )
    ..registerLazySingleton<BusinessRulesRepository>(
      () => dataMode == DataMode.api
          ? RemoteBusinessRulesRepository(client: injector<ApiClient>())
          : InMemoryBusinessRulesRepository(),
    )
    ..registerLazySingleton<PaymentMethodRepository>(
      () => dataMode == DataMode.api
          ? RemotePaymentMethodRepository(client: injector<ApiClient>())
          : InMemoryPaymentMethodRepository(),
    )
    ..registerLazySingleton<TransferRepository>(
      () => dataMode == DataMode.api
          ? RemoteTransferRepository(
              client: injector<ApiClient>(),
              session: injector<SessionRepository>(),
            )
          : InMemoryTransferRepository(
              session: injector<SessionRepository>(),
              products: injector<ProductRepository>(),
              inventory: injector<InventoryRepository>(),
            ),
    )
    ..registerLazySingleton<SalesRepository>(
      () => dataMode == DataMode.api
          ? RemoteSalesRepository(client: injector<ApiClient>())
          : SalesRepositoryImpl(
              dataSource: injector<SalesDataSource>(),
              sessionRepository: injector<SessionRepository>(),
              recordStock: (drafts) =>
                  injector<InventoryRepository>().recordMovements(drafts),
            ),
    )
    ..registerLazySingleton<CashRegisterRepository>(
      () => dataMode == DataMode.api
          ? RemoteCashRegisterRepository(
              client: injector<ApiClient>(),
              session: injector<SessionRepository>(),
            )
          : CashRegisterRepositoryImpl(
              dataSource: injector<CashRegisterDataSource>(),
              sessionRepository: injector<SessionRepository>(),
              salesRepository: injector<SalesRepository>(),
            ),
    );
}

void _registerUseCases() {
  if (injector.isRegistered<DemoOrderSimulator>()) {
    injector
      ..registerLazySingleton<SimulateIncomingOrder>(
        () => SimulateIncomingOrder(
          simulator: injector<DemoOrderSimulator>(),
          storeSettingsRepository: injector<StoreSettingsRepository>(),
        ),
      )
      ..registerLazySingleton<ImportOrder>(
        () => ImportOrder(
          orderRepository: injector<DemoOrderSimulator>(),
          productRepository: injector<ProductRepository>(),
          storeSettingsRepository: injector<StoreSettingsRepository>(),
        ),
      )
      ..registerFactory<ImportOrderCubit>(
        () => ImportOrderCubit(injector<ImportOrder>()),
      );
  }
  injector
    // Auth.
    ..registerLazySingleton<SignInWithEmail>(
      () => SignInWithEmail(injector<AuthRepository>()),
    )
    ..registerLazySingleton<RegisterAccount>(
      () => RegisterAccount(injector<AuthRepository>()),
    )
    ..registerLazySingleton<RegisterBusiness>(
      () => RegisterBusiness(injector<AuthRepository>()),
    )
    ..registerLazySingleton<ChangePassword>(
      () => ChangePassword(injector<AuthRepository>()),
    )
    ..registerLazySingleton<LoadMemberships>(
      () => LoadMemberships(injector<AuthRepository>()),
    )
    ..registerLazySingleton<SelectBusiness>(
      () => SelectBusiness(injector<AuthRepository>()),
    )
    ..registerLazySingleton<SelectBranch>(
      () => SelectBranch(injector<AuthRepository>()),
    )
    ..registerLazySingleton<SignOut>(() => SignOut(injector<AuthRepository>()))
    ..registerLazySingleton<PickBusinessLogo>(
      () => PickBusinessLogo(injector<PhotoCapturer>()),
    )
    ..registerLazySingleton<SaveBusinessProfile>(
      () => SaveBusinessProfile(injector<AuthRepository>()),
    )
    ..registerLazySingleton<GetSessionInfo>(
      () => GetSessionInfo(injector<SessionRepository>()),
    )
    // Catalog.
    ..registerLazySingleton<GetProducts>(
      () => GetProducts(injector<ProductRepository>()),
    )
    ..registerLazySingleton<GetProductPage>(
      () => GetProductPage(injector<ProductRepository>()),
    )
    ..registerLazySingleton<SetProductArchived>(
      () => SetProductArchived(injector<ProductRepository>()),
    )
    ..registerLazySingleton<SetBranchPrice>(
      () => SetBranchPrice(injector<ProductRepository>()),
    )
    ..registerLazySingleton<GetCategories>(
      () => GetCategories(injector<ProductRepository>()),
    )
    ..registerLazySingleton<GetLowStockProducts>(
      () => GetLowStockProducts(injector<ProductRepository>()),
    )
    ..registerLazySingleton<CreateProduct>(
      () => CreateProduct(injector<ProductRepository>()),
    )
    ..registerLazySingleton<ReceiveStock>(
      () => ReceiveStock(injector<InventoryRepository>()),
    )
    ..registerLazySingleton<AdjustStock>(
      () => AdjustStock(injector<InventoryRepository>()),
    )
    // Notifications and push.
    ..registerLazySingleton<GetNotifications>(
      () => GetNotifications(injector<NotificationRepository>()),
    )
    ..registerLazySingleton<MarkNotificationRead>(
      () => MarkNotificationRead(injector<NotificationRepository>()),
    )
    ..registerLazySingleton<MarkAllNotificationsRead>(
      () => MarkAllNotificationsRead(injector<NotificationRepository>()),
    )
    ..registerLazySingleton<SyncDevice>(
      () => SyncDevice(
        repository: injector<DeviceRepository>(),
        deviceInfo: injector<DeviceInfoProvider>(),
        push: injector<PushService>(),
      ),
    )
    // Online orders and store.
    ..registerLazySingleton<GetOrders>(
      () => GetOrders(injector<OrderRepository>()),
    )
    ..registerLazySingleton<GetOrder>(
      () => GetOrder(injector<OrderRepository>()),
    )
    ..registerLazySingleton<WatchOrders>(
      () => WatchOrders(injector<OrderRepository>()),
    )
    ..registerLazySingleton<UpdateOrderStatus>(
      () => UpdateOrderStatus(injector<OrderRepository>()),
    )
    ..registerLazySingleton<EditOrder>(
      () => EditOrder(injector<OrderRepository>()),
    )
    ..registerLazySingleton<PrepareOrderCheckout>(
      () => PrepareOrderCheckout(
        orderRepository: injector<OrderRepository>(),
        productRepository: injector<ProductRepository>(),
        cashRegisterRepository: injector<CashRegisterRepository>(),
      ),
    )
    ..registerFactoryParam<CheckoutOrder, String, void>(
      (String orderId, _) => CheckoutOrder(
        orderRepository: injector<OrderRepository>(),
        cashRegisterRepository: injector<CashRegisterRepository>(),
        orderId: orderId,
      ),
    )
    ..registerLazySingleton<GetStoreSettings>(
      () => GetStoreSettings(injector<StoreSettingsRepository>()),
    )
    ..registerLazySingleton<SaveStoreSettings>(
      () => SaveStoreSettings(injector<StoreSettingsRepository>()),
    )
    ..registerLazySingleton<GetStockMovements>(
      () => GetStockMovements(injector<InventoryRepository>()),
    )
    ..registerLazySingleton<GetStockMovementPage>(
      () => GetStockMovementPage(injector<InventoryRepository>()),
    )
    ..registerLazySingleton<SearchCustomers>(
      () => SearchCustomers(injector<CustomerRepository>()),
    )
    ..registerLazySingleton<GetCustomer>(
      () => GetCustomer(injector<CustomerRepository>()),
    )
    ..registerLazySingleton<SaveCustomer>(
      () => SaveCustomer(injector<CustomerRepository>()),
    )
    ..registerLazySingleton<DeleteCustomer>(
      () => DeleteCustomer(injector<CustomerRepository>()),
    )
    ..registerLazySingleton<GetCustomerSales>(
      () => GetCustomerSales(injector<CustomerRepository>()),
    )
    ..registerLazySingleton<SearchSuppliers>(
      () => SearchSuppliers(injector<SupplierRepository>()),
    )
    ..registerLazySingleton<SaveSupplier>(
      () => SaveSupplier(injector<SupplierRepository>()),
    )
    ..registerLazySingleton<GetPurchaseOrders>(
      () => GetPurchaseOrders(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<GetPurchaseOrder>(
      () => GetPurchaseOrder(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<SavePurchaseOrder>(
      () => SavePurchaseOrder(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<ConfirmPurchaseOrder>(
      () => ConfirmPurchaseOrder(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<ReceivePurchase>(
      () => ReceivePurchase(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<CancelPurchaseOrder>(
      () => CancelPurchaseOrder(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<PayPurchase>(
      () => PayPurchase(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<GetPayables>(
      () => GetPayables(injector<PurchaseOrderRepository>()),
    )
    ..registerLazySingleton<GetReorderList>(
      () => GetReorderList(injector<StockAlertsRepository>()),
    )
    ..registerLazySingleton<SetMinStock>(
      () => SetMinStock(injector<StockAlertsRepository>()),
    )
    ..registerLazySingleton<GetTeam>(() => GetTeam(injector<TeamRepository>()))
    ..registerLazySingleton<GetPermissionCatalog>(
      () => GetPermissionCatalog(injector<TeamRepository>()),
    )
    ..registerLazySingleton<AddMember>(
      () => AddMember(injector<TeamRepository>()),
    )
    ..registerLazySingleton<UpdateMember>(
      () => UpdateMember(injector<TeamRepository>()),
    )
    ..registerLazySingleton<RemoveMember>(
      () => RemoveMember(injector<TeamRepository>()),
    )
    ..registerLazySingleton<ResetMemberPassword>(
      () => ResetMemberPassword(injector<TeamRepository>()),
    )
    ..registerLazySingleton<SaveRole>(
      () => SaveRole(injector<TeamRepository>()),
    )
    ..registerLazySingleton<DeleteRole>(
      () => DeleteRole(injector<TeamRepository>()),
    )
    ..registerLazySingleton<ClearMemberPin>(
      () => ClearMemberPin(injector<TeamRepository>()),
    )
    ..registerLazySingleton<GetPinUsers>(
      () => GetPinUsers(injector<QuickSwitchRepository>()),
    )
    ..registerLazySingleton<SwitchUser>(
      () => SwitchUser(injector<QuickSwitchRepository>()),
    )
    ..registerLazySingleton<SetPin>(
      () => SetPin(injector<QuickSwitchRepository>()),
    )
    ..registerLazySingleton<GetActivityPage>(
      () => GetActivityPage(injector<ActivityRepository>()),
    )
    ..registerLazySingleton<GetBusinessRules>(
      () => GetBusinessRules(injector<BusinessRulesRepository>()),
    )
    ..registerLazySingleton<SaveBusinessRules>(
      () => SaveBusinessRules(injector<BusinessRulesRepository>()),
    )
    ..registerLazySingleton<GetPaymentMethods>(
      () => GetPaymentMethods(injector<PaymentMethodRepository>()),
    )
    ..registerLazySingleton<CreatePaymentMethod>(
      () => CreatePaymentMethod(injector<PaymentMethodRepository>()),
    )
    ..registerLazySingleton<UpdatePaymentMethod>(
      () => UpdatePaymentMethod(injector<PaymentMethodRepository>()),
    )
    ..registerLazySingleton<ReorderPaymentMethods>(
      () => ReorderPaymentMethods(injector<PaymentMethodRepository>()),
    )
    ..registerLazySingleton<UploadPaymentMethodQr>(
      () => UploadPaymentMethodQr(injector<PaymentMethodRepository>()),
    )
    ..registerLazySingleton<GetTransfers>(
      () => GetTransfers(injector<TransferRepository>()),
    )
    ..registerLazySingleton<GetTransfer>(
      () => GetTransfer(injector<TransferRepository>()),
    )
    ..registerLazySingleton<GetTransferDestinations>(
      () => GetTransferDestinations(injector<TransferRepository>()),
    )
    ..registerLazySingleton<CreateTransfer>(
      () => CreateTransfer(injector<TransferRepository>()),
    )
    ..registerLazySingleton<SendTransfer>(
      () => SendTransfer(injector<TransferRepository>()),
    )
    ..registerLazySingleton<ReceiveTransfer>(
      () => ReceiveTransfer(injector<TransferRepository>()),
    )
    ..registerLazySingleton<CancelTransfer>(
      () => CancelTransfer(injector<TransferRepository>()),
    )
    ..registerLazySingleton<FindProductByCode>(
      () => FindProductByCode(injector<ProductRepository>()),
    )
    ..registerLazySingleton<SuggestSku>(
      () => SuggestSku(injector<ProductRepository>()),
    )
    ..registerLazySingleton<GetCategoryOverview>(
      () => GetCategoryOverview(injector<ProductRepository>()),
    )
    ..registerLazySingleton<CreateCategory>(
      () => CreateCategory(injector<ProductRepository>()),
    )
    ..registerLazySingleton<RenameCategory>(
      () => RenameCategory(injector<ProductRepository>()),
    )
    ..registerLazySingleton<ReorderCategories>(
      () => ReorderCategories(injector<ProductRepository>()),
    )
    ..registerLazySingleton<SetCategoryArchived>(
      () => SetCategoryArchived(injector<ProductRepository>()),
    )
    ..registerLazySingleton<UpdateProduct>(
      () => UpdateProduct(injector<ProductRepository>()),
    )
    ..registerLazySingleton<GetProduct>(
      () => GetProduct(injector<ProductRepository>()),
    )
    ..registerLazySingleton<RemovePhotoBackground>(
      () => RemovePhotoBackground(injector<ImageBackgroundRemover>()),
    )
    ..registerLazySingleton<CaptureProductPhoto>(
      () => CaptureProductPhoto(injector<PhotoCapturer>()),
    )
    // Sales.
    ..registerLazySingleton<RegisterSale>(
      () => RegisterSale(
        salesRepository: injector<SalesRepository>(),
        cashRegisterRepository: injector<CashRegisterRepository>(),
        allowSaleWithoutSession: () =>
            injector<BusinessRulesRepository>().current.allowSaleWithoutSession,
      ),
    )
    ..registerLazySingleton<GetSales>(
      () => GetSales(injector<SalesRepository>()),
    )
    ..registerLazySingleton<GetSalePage>(
      () => GetSalePage(injector<SalesRepository>()),
    )
    ..registerLazySingleton<PrepareReceipt>(
      () => PrepareReceipt(injector<SalesRepository>()),
    )
    ..registerLazySingleton<QuoteSale>(
      () => QuoteSale(injector<SalesRepository>()),
    )
    ..registerLazySingleton<GetSale>(() => GetSale(injector<SalesRepository>()))
    ..registerLazySingleton<CancelSale>(
      () => CancelSale(
        salesRepository: injector<SalesRepository>(),
        cashRegisterRepository: injector<CashRegisterRepository>(),
      ),
    )
    ..registerLazySingleton<RegisterReturn>(
      () => RegisterReturn(
        salesRepository: injector<SalesRepository>(),
        cashRegisterRepository: injector<CashRegisterRepository>(),
        returnWindowDays: () =>
            injector<BusinessRulesRepository>().current.returnWindowDays,
      ),
    )
    ..registerLazySingleton<GetDailySalesSummary>(
      () => GetDailySalesSummary(injector<SalesRepository>()),
    )
    ..registerLazySingleton<GetPairedPrinters>(
      () => GetPairedPrinters(injector<ReceiptPrinter>()),
    )
    ..registerLazySingleton<PrintReceipt>(
      () => PrintReceipt(injector<ReceiptPrinter>()),
    )
    ..registerLazySingleton<ShareReceipt>(
      () => ShareReceipt(injector<ReceiptSharer>()),
    )
    // Cash drawer.
    ..registerLazySingleton<GetCurrentCashSession>(
      () => GetCurrentCashSession(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<OpenCashSession>(
      () => OpenCashSession(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<CloseCashSession>(
      () => CloseCashSession(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<GetCashCloseSummary>(
      () => GetCashCloseSummary(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<GetCashRegisters>(
      () => GetCashRegisters(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<SelectCashRegister>(
      () => SelectCashRegister(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<RecordCashMovement>(
      () => RecordCashMovement(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<GetCashMovements>(
      () => GetCashMovements(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<GetCashSessionPage>(
      () => GetCashSessionPage(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<GetCashSession>(
      () => GetCashSession(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<CreateCashRegister>(
      () => CreateCashRegister(injector<CashRegisterRepository>()),
    )
    ..registerLazySingleton<UpdateCashRegister>(
      () => UpdateCashRegister(injector<CashRegisterRepository>()),
    )
    // Dashboard.
    ..registerLazySingleton<GetDashboardSnapshot>(
      () => GetDashboardSnapshot(
        salesRepository: injector<SalesRepository>(),
        cashRegisterRepository: injector<CashRegisterRepository>(),
        productRepository: injector<ProductRepository>(),
        sessionRepository: injector<SessionRepository>(),
      ),
    );
}

void _registerCubits() {
  injector
    // Session-scoped: the cart and the drawer must survive navigation.
    ..registerLazySingleton<SessionCubit>(
      () => SessionCubit(injector<GetSessionInfo>()),
    )
    ..registerLazySingleton<CartCubit>(CartCubit.new)
    ..registerLazySingleton<BusinessRulesCubit>(
      () => BusinessRulesCubit(
        getBusinessRules: injector<GetBusinessRules>(),
        saveBusinessRules: injector<SaveBusinessRules>(),
      ),
    )
    ..registerLazySingleton<CashRegisterCubit>(
      () => CashRegisterCubit(
        getCashRegisters: injector<GetCashRegisters>(),
        selectCashRegister: injector<SelectCashRegister>(),
        openCashSession: injector<OpenCashSession>(),
      ),
    )
    ..registerLazySingleton<DashboardCubit>(
      () => DashboardCubit(injector<GetDashboardSnapshot>()),
    )
    // Screen-scoped.
    ..registerFactory<SignInCubit>(
      () => SignInCubit(signInWithEmail: injector<SignInWithEmail>()),
    )
    ..registerFactory<ChangePasswordCubit>(
      () => ChangePasswordCubit(injector<ChangePassword>()),
    )
    ..registerFactory<ContextSelectorCubit>(
      () => ContextSelectorCubit(
        loadMemberships: injector<LoadMemberships>(),
        selectBusiness: injector<SelectBusiness>(),
        selectBranch: injector<SelectBranch>(),
        session: injector<SessionRepository>(),
      ),
    )
    ..registerFactory<RegistrationCubit>(
      () => RegistrationCubit(
        registerAccount: injector<RegisterAccount>(),
        registerBusiness: injector<RegisterBusiness>(),
        pickBusinessLogo: injector<PickBusinessLogo>(),
      ),
    )
    ..registerFactory<CatalogCubit>(
      () => CatalogCubit(
        getProducts: injector<GetProducts>(),
        getProductPage: injector<GetProductPage>(),
        getCategories: injector<GetCategories>(),
        findProductByCode: injector<FindProductByCode>(),
      ),
    )
    ..registerFactory<ProductFormCubit>(
      () => ProductFormCubit(
        getCategories: injector<GetCategories>(),
        createCategory: injector<CreateCategory>(),
        getProduct: injector<GetProduct>(),
        createProduct: injector<CreateProduct>(),
        updateProduct: injector<UpdateProduct>(),
        captureProductPhoto: injector<CaptureProductPhoto>(),
        removePhotoBackground: injector<RemovePhotoBackground>(),
        suggestSku: injector<SuggestSku>(),
      ),
    )
    ..registerFactory<NotificationsCubit>(
      () => NotificationsCubit(
        getNotifications: injector<GetNotifications>(),
        markRead: injector<MarkNotificationRead>(),
        markAllRead: injector<MarkAllNotificationsRead>(),
        refreshes: _notificationRefreshes(),
      ),
    )
    ..registerFactory<OrdersBadgeCubit>(
      () => OrdersBadgeCubit(
        getOrders: injector<GetOrders>(),
        watchOrders: injector<WatchOrders>(),
      ),
    )
    ..registerFactory<OrdersInboxCubit>(
      () => OrdersInboxCubit(
        getOrders: injector<GetOrders>(),
        watchOrders: injector<WatchOrders>(),
        simulateIncomingOrder: injector.isRegistered<SimulateIncomingOrder>()
            ? injector<SimulateIncomingOrder>()
            : null,
      ),
    )
    ..registerFactoryParam<OrderDetailCubit, String, void>(
      (String orderId, _) => OrderDetailCubit(
        getOrder: injector<GetOrder>(),
        watchOrders: injector<WatchOrders>(),
        updateOrderStatus: injector<UpdateOrderStatus>(),
        editOrder: injector<EditOrder>(),
        prepareOrderCheckout: injector<PrepareOrderCheckout>(),
        launcher: injector<ExternalLauncher>(),
        orderId: orderId,
      ),
    )
    ..registerFactory<OnlineStoreCubit>(
      () => OnlineStoreCubit(
        getStoreSettings: injector<GetStoreSettings>(),
        saveStoreSettings: injector<SaveStoreSettings>(),
        getProductPage: injector<GetProductPage>(),
        getPaymentMethods: injector<GetPaymentMethods>(),
        updatePaymentMethod: injector<UpdatePaymentMethod>(),
        launcher: injector<ExternalLauncher>(),
      ),
    )
    ..registerFactory<SalesHistoryCubit>(
      () => SalesHistoryCubit(
        getSalePage: injector<GetSalePage>(),
        getPaymentMethods: injector<GetPaymentMethods>(),
      ),
    )
    ..registerFactoryParam<SaleDetailCubit, String, void>(
      (String saleId, _) => SaleDetailCubit(
        getSale: injector<GetSale>(),
        getCurrentCashSession: injector<GetCurrentCashSession>(),
        cancelSale: injector<CancelSale>(),
        returnWindowDays: () =>
            injector<BusinessRulesRepository>().current.returnWindowDays,
        saleId: saleId,
      ),
    )
    ..registerFactoryParam<ReturnSaleCubit, String, void>(
      (String saleId, _) => ReturnSaleCubit(
        getSale: injector<GetSale>(),
        registerReturn: injector<RegisterReturn>(),
        getPaymentMethods: injector<GetPaymentMethods>(),
        saleId: saleId,
      ),
    )
    ..registerFactory<PrintReceiptCubit>(
      () => PrintReceiptCubit(
        getPairedPrinters: injector<GetPairedPrinters>(),
        printReceipt: injector<PrintReceipt>(),
        prepareReceipt: injector<PrepareReceipt>(),
      ),
    )
    ..registerFactory<ShareReceiptCubit>(
      () => ShareReceiptCubit(
        shareReceipt: injector<ShareReceipt>(),
        prepareReceipt: injector<PrepareReceipt>(),
      ),
    )
    ..registerFactory<CashCloseCubit>(
      () => CashCloseCubit(
        getCashCloseSummary: injector<GetCashCloseSummary>(),
        closeCashSession: injector<CloseCashSession>(),
      ),
    )
    ..registerFactory<CategoriesCubit>(
      () => CategoriesCubit(
        getCategoryOverview: injector<GetCategoryOverview>(),
        createCategory: injector<CreateCategory>(),
        renameCategory: injector<RenameCategory>(),
        reorderCategories: injector<ReorderCategories>(),
        setCategoryArchived: injector<SetCategoryArchived>(),
      ),
    )
    ..registerFactory<SignOutCubit>(
      () => SignOutCubit(signOut: injector<SignOut>()),
    )
    ..registerFactoryParam<BusinessSettingsCubit, BusinessProfile, void>(
      (BusinessProfile business, _) => BusinessSettingsCubit(
        business: business,
        saveBusinessProfile: injector<SaveBusinessProfile>(),
        pickBusinessLogo: injector<PickBusinessLogo>(),
      ),
    )
    ..registerFactory<ReceiveStockCubit>(
      () => ReceiveStockCubit(
        getProduct: injector<GetProduct>(),
        getProductPage: injector<GetProductPage>(),
        findProductByCode: injector<FindProductByCode>(),
        receiveStock: injector<ReceiveStock>(),
      ),
    )
    ..registerFactoryParam<AdjustStockCubit, String, void>(
      (String productId, _) => AdjustStockCubit(
        getProduct: injector<GetProduct>(),
        adjustStock: injector<AdjustStock>(),
        productId: productId,
      ),
    )
    ..registerFactory<CustomersCubit>(
      () => CustomersCubit(searchCustomers: injector<SearchCustomers>()),
    )
    // param1: also the inactive ones ("Proveedores"), not in the picker.
    ..registerFactoryParam<SuppliersCubit, bool, void>(
      (bool includeInactive, _) => SuppliersCubit(
        searchSuppliers: injector<SearchSuppliers>(),
        includeInactive: includeInactive,
      ),
    )
    ..registerFactory<PurchaseOrdersCubit>(
      () =>
          PurchaseOrdersCubit(getPurchaseOrders: injector<GetPurchaseOrders>()),
    )
    ..registerFactory<ReorderCubit>(
      () => ReorderCubit(
        branchId: injector<SessionRepository>().activeBranch?.id ?? '',
        getReorderList: injector<GetReorderList>(),
        launcher: injector<ExternalLauncher>(),
      ),
    )
    ..registerFactory<PayablesCubit>(
      () => PayablesCubit(getPayables: injector<GetPayables>()),
    )
    // param1: the draft to edit, `null` for a new order (to the active
    // branch); param2: what a new order starts with.
    ..registerFactoryParam<PurchaseFormCubit, String?, PurchaseOrderDraft?>(
      (String? orderId, PurchaseOrderDraft? initialDraft) => PurchaseFormCubit(
        orderId: orderId,
        initialDraft: initialDraft,
        branchId: injector<SessionRepository>().activeBranch?.id ?? '',
        getPurchaseOrder: injector<GetPurchaseOrder>(),
        savePurchaseOrder: injector<SavePurchaseOrder>(),
        getProductPage: injector<GetProductPage>(),
        findProductByCode: injector<FindProductByCode>(),
      ),
    )
    ..registerFactoryParam<PurchaseDetailCubit, String, void>(
      (String orderId, _) => PurchaseDetailCubit(
        orderId: orderId,
        getPurchaseOrder: injector<GetPurchaseOrder>(),
        confirmPurchaseOrder: injector<ConfirmPurchaseOrder>(),
        cancelPurchaseOrder: injector<CancelPurchaseOrder>(),
        payPurchase: injector<PayPurchase>(),
        getPaymentMethods: injector<GetPaymentMethods>(),
        launcher: injector<ExternalLauncher>(),
      ),
    )
    ..registerFactoryParam<ReceivePurchaseCubit, String, void>(
      (String orderId, _) => ReceivePurchaseCubit(
        orderId: orderId,
        getPurchaseOrder: injector<GetPurchaseOrder>(),
        receivePurchase: injector<ReceivePurchase>(),
      ),
    )
    ..registerFactoryParam<CustomerDetailCubit, String, void>(
      (String customerId, _) => CustomerDetailCubit(
        customerId: customerId,
        getCustomer: injector<GetCustomer>(),
        getCustomerSales: injector<GetCustomerSales>(),
        saveCustomer: injector<SaveCustomer>(),
        deleteCustomer: injector<DeleteCustomer>(),
      ),
    )
    ..registerFactory<TeamCubit>(
      () => TeamCubit(
        getTeam: injector<GetTeam>(),
        getPermissionCatalog: injector<GetPermissionCatalog>(),
        addMember: injector<AddMember>(),
        updateMember: injector<UpdateMember>(),
        removeMember: injector<RemoveMember>(),
        resetMemberPassword: injector<ResetMemberPassword>(),
        saveRole: injector<SaveRole>(),
        deleteRole: injector<DeleteRole>(),
        clearMemberPin: injector<ClearMemberPin>(),
      ),
    )
    ..registerFactory<ActivityCubit>(
      () => ActivityCubit(getActivityPage: injector<GetActivityPage>()),
    )
    ..registerFactory<QuickSwitchCubit>(
      () => QuickSwitchCubit(
        getPinUsers: injector<GetPinUsers>(),
        switchUser: injector<SwitchUser>(),
      ),
    )
    ..registerFactory<CashMovementsCubit>(
      () => CashMovementsCubit(
        getCashMovements: injector<GetCashMovements>(),
        recordCashMovement: injector<RecordCashMovement>(),
        pickImage: injector<PickBusinessLogo>().call,
      ),
    )
    ..registerFactory<CashSessionsCubit>(
      () =>
          CashSessionsCubit(getCashSessionPage: injector<GetCashSessionPage>()),
    )
    ..registerFactoryParam<CashSessionDetailCubit, String, void>(
      (String sessionId, _) => CashSessionDetailCubit(
        getCashSession: injector<GetCashSession>(),
        sessionId: sessionId,
      ),
    )
    ..registerFactory<CashRegistersCubit>(
      () => CashRegistersCubit(
        getCashRegisters: injector<GetCashRegisters>(),
        createCashRegister: injector<CreateCashRegister>(),
        updateCashRegister: injector<UpdateCashRegister>(),
      ),
    )
    ..registerFactory<PaymentMethodsCubit>(
      () => PaymentMethodsCubit(
        getPaymentMethods: injector<GetPaymentMethods>(),
        createPaymentMethod: injector<CreatePaymentMethod>(),
        updatePaymentMethod: injector<UpdatePaymentMethod>(),
        reorderPaymentMethods: injector<ReorderPaymentMethods>(),
        uploadQr: injector<UploadPaymentMethodQr>(),
        // The same camera/gallery picker as the business logo.
        pickImage: injector<PickBusinessLogo>().call,
      ),
    )
    ..registerFactory<TransfersCubit>(
      () => TransfersCubit(getTransfers: injector<GetTransfers>()),
    )
    ..registerFactory<TransferFormCubit>(
      () => TransferFormCubit(
        getDestinations: injector<GetTransferDestinations>(),
        getProductPage: injector<GetProductPage>(),
        createTransfer: injector<CreateTransfer>(),
        sendTransfer: injector<SendTransfer>(),
      ),
    )
    ..registerFactoryParam<TransferDetailCubit, String, void>(
      (String transferId, _) => TransferDetailCubit(
        transferId: transferId,
        getTransfer: injector<GetTransfer>(),
        sendTransfer: injector<SendTransfer>(),
        receiveTransfer: injector<ReceiveTransfer>(),
        cancelTransfer: injector<CancelTransfer>(),
      ),
    )
    ..registerFactoryParam<StockMovementsCubit, String?, void>(
      (String? productId, _) => StockMovementsCubit(
        getStockMovementPage: injector<GetStockMovementPage>(),
        productId: productId,
      ),
    )
    ..registerFactoryParam<ProductDetailCubit, String, void>(
      (String productId, _) => ProductDetailCubit(
        getStockMovements: injector<GetStockMovements>(),
        getProduct: injector<GetProduct>(),
        setProductArchived: injector<SetProductArchived>(),
        setBranchPrice: injector<SetBranchPrice>(),
        productId: productId,
      ),
    )
    ..registerFactoryParam<CheckoutCubit, Cart, void>(
      (Cart cart, _) => CheckoutCubit(
        registerSale: injector<RegisterSale>(),
        getPaymentMethods: injector<GetPaymentMethods>(),
        quoteSale: injector<QuoteSale>(),
        cart: cart,
        allowCustomer: true,
      ),
    );
}

/// When the bell reloads: a notification from the socket, a push with the
/// app open, or another business. Without the API only the push (none).
Stream<void> _notificationRefreshes() {
  final List<Stream<void>> sources = <Stream<void>>[
    injector<PushService>().received,
    if (injector.isRegistered<RealtimeClient>()) ...<Stream<void>>[
      injector<RealtimeClient>().events
          .where((RealtimeEvent e) => e.name == 'notification.created')
          .map((_) {}),
      injector<RealtimeClient>().resynced,
    ],
  ];
  final StreamController<void> merged = StreamController<void>.broadcast();
  for (final Stream<void> source in sources) {
    source.listen(merged.add);
  }
  return merged.stream;
}
