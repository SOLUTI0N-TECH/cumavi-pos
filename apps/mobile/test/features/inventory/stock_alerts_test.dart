import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/services/external_launcher.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/datasources/in_memory_product_data_source.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/stock_level.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/datasources/in_memory_inventory_data_source.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/repositories/inventory_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/stock_alerts_repositories.dart';
import 'package:cumavi_pos_mobile/features/inventory/domain/stock_alerts.dart';
import 'package:cumavi_pos_mobile/features/inventory/presentation/cubit/reorder_cubit.dart';
import 'package:cumavi_pos_mobile/features/inventory/presentation/screens/reorder_screen.dart';
import 'package:cumavi_pos_mobile/features/purchases/data/purchase_order_repositories.dart';
import 'package:cumavi_pos_mobile/features/purchases/data/supplier_repositories.dart';
import 'package:cumavi_pos_mobile/features/purchases/domain/purchase_orders.dart';
import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

/// A `GET /stock/reorder` answer like the backend's: a variant and a simple
/// product (its default variant, without a label) from one supplier, and a
/// product never bought.
Map<String, Object?> reorderDto() => <String, Object?>{
  'threshold': 5,
  'count': 3,
  'groups': <Object?>[
    <String, Object?>{
      'supplier': <String, Object?>{
        'id': 'su1',
        'name': 'Distribuidora Andina',
        'phone': '71234500',
      },
      'items': <Object?>[
        <String, Object?>{
          'productId': 'p1',
          'variantId': 'v-m',
          'productName': 'Polera básica',
          'variantLabel': 'M',
          'sku': 'POL-M',
          'quantity': 0,
          'minStock': 4,
          'minSource': 'variant',
          'incoming': 2,
          'suggestedQuantity': 6,
          'lastUnitCost': 38.5,
          'lastPurchasedAt': '2026-12-01T12:00:00.000Z',
        },
        <String, Object?>{
          'productId': 'p2',
          'variantId': 'v-default',
          'productName': 'Billetera de cuero',
          'variantLabel': null,
          'sku': null,
          'quantity': 1,
          'minStock': 5,
          'minSource': 'business',
          'incoming': 0,
          'suggestedQuantity': 9,
          'lastUnitCost': null,
          'lastPurchasedAt': '2026-11-20T12:00:00.000Z',
        },
      ],
    },
    <String, Object?>{
      'supplier': null,
      'items': <Object?>[
        <String, Object?>{
          'productId': 'p3',
          'variantId': 'v-default-3',
          'productName': 'Gorra',
          'variantLabel': null,
          'sku': null,
          'quantity': 2,
          'minStock': 3,
          'minSource': 'variant',
          'incoming': 0,
          'suggestedQuantity': 4,
          'lastPurchasedAt': null,
        },
      ],
    },
  ],
};

void main() {
  group('RemoteStockAlertsRepository', () {
    test('maps the reorder list; a simple product has no variant', () async {
      final FakeAdapter adapter = FakeAdapter((_) => ok(reorderDto()));
      final RemoteStockAlertsRepository repository =
          RemoteStockAlertsRepository(client: await fakeClient(adapter));

      final ReorderList list = (await repository.getReorderList()).valueOrNull!;

      expect(adapter.requests.single.uri.path, '/v1/stock/reorder');
      expect(list.threshold, 5);
      expect(list.count, 3);
      final ReorderGroup andina = list.groups.first;
      expect(andina.supplier?.name, 'Distribuidora Andina');
      expect(andina.supplier?.phone, '71234500');
      final ReorderItem variant = andina.items.first;
      expect(variant.variantId, 'v-m');
      expect(variant.displayName, 'Polera básica · M');
      expect(variant.isOut, isTrue);
      expect(variant.incoming, 2);
      expect(variant.lastUnitCost, 38.5);
      expect(variant.minFromBusiness, isFalse);
      final ReorderItem simple = andina.items.last;
      expect(simple.variantId, isNull);
      expect(simple.variantLabel, isNull);
      expect(simple.minFromBusiness, isTrue);
      expect(simple.lastUnitCost, isNull);
      expect(list.groups.last.supplier, isNull);
      expect(list.groups.last.items.single.lastPurchasedAt, isNull);
    });

    test('saves minimums; null goes back to the default', () async {
      final FakeAdapter adapter = FakeAdapter((_) => ok(<Object?>[]));
      final RemoteStockAlertsRepository repository =
          RemoteStockAlertsRepository(client: await fakeClient(adapter));

      final Result<void> result = await repository.setMinStock(
        const <MinStockChange>[
          MinStockChange(productId: 'p1', variantId: 'v-m', minStock: 4),
          MinStockChange(productId: 'p2', minStock: null),
        ],
      );

      expect(result, isA<Success<void>>());
      final RequestOptions request = adapter.requests.single;
      expect(request.method, 'PATCH');
      expect(request.uri.path, '/v1/stock/min');
      expect(request.data, <String, Object?>{
        'items': <Object?>[
          <String, Object?>{
            'productId': 'p1',
            'variantId': 'v-m',
            'minStock': 4,
          },
          <String, Object?>{'productId': 'p2', 'minStock': null},
        ],
      });
    });
  });

  test('SetMinStock refuses nothing, too many or a negative minimum', () async {
    final _CountingRepository repository = _CountingRepository();
    final SetMinStock setMinStock = SetMinStock(repository);

    for (final List<MinStockChange> changes in <List<MinStockChange>>[
      const <MinStockChange>[],
      List<MinStockChange>.filled(
        201,
        const MinStockChange(productId: 'p1', minStock: 1),
      ),
      const <MinStockChange>[MinStockChange(productId: 'p1', minStock: -1)],
    ]) {
      final Result<void> result = await setMinStock(changes);
      expect(
        result.failureOrNull,
        const ValidationFailure(FailureCode.invalidStockQuantity),
      );
    }
    expect(repository.saves, 0);
    expect(
      await setMinStock(const <MinStockChange>[
        MinStockChange(productId: 'p1', minStock: 0),
      ]),
      isA<Success<void>>(),
    );
    expect(repository.saves, 1);
  });

  test('a group becomes a purchase draft with the chosen units', () {
    const ReorderGroup group = ReorderGroup(
      supplier: PurchaseSupplierRef(id: 'su1', name: 'Andina'),
      items: <ReorderItem>[
        ReorderItem(
          productId: 'p1',
          variantId: 'v-m',
          productName: 'Polera',
          variantLabel: 'M',
          quantity: 0,
          minStock: 4,
          suggestedQuantity: 6,
          lastUnitCost: 38,
        ),
        ReorderItem(
          productId: 'p2',
          productName: 'Billetera',
          quantity: 1,
          minStock: 5,
          suggestedQuantity: 9,
        ),
      ],
    );

    final PurchaseOrderDraft draft = group.toPurchaseDraft(
      branchId: 'c1',
      quantities: const <String, int>{'p1:v-m': 10, 'p2:': 0},
    );

    expect(draft.supplierId, 'su1');
    expect(draft.branchId, 'c1');
    expect(draft.lines, const <PurchaseDraftLine>[
      PurchaseDraftLine(
        productId: 'p1',
        variantId: 'v-m',
        productName: 'Polera',
        variantLabel: 'M',
        quantity: 10,
        unitCost: 38,
      ),
    ]);
  });

  group('InMemoryStockAlertsRepository', () {
    late InMemoryProductDataSource catalog;
    late InMemoryStockAlertsRepository repository;

    setUp(() {
      StockRules.lowStockThreshold = 5;
      catalog = InMemoryProductDataSource(latency: Duration.zero);
      repository = InMemoryStockAlertsRepository(
        products: catalog,
        session: InMemorySessionStore(),
        purchases: InMemoryPurchaseOrderRepository(
          session: InMemorySessionStore(),
          suppliers: InMemorySupplierRepository(latency: Duration.zero),
          inventory: InventoryRepositoryImpl(
            dataSource: InMemoryInventoryDataSource(
              products: catalog,
              latency: Duration.zero,
            ),
            sessionRepository: InMemorySessionStore(),
          ),
          latency: Duration.zero,
        ),
        latency: Duration.zero,
      );
    });

    ReorderItem? find(ReorderList list, String productId) {
      for (final ReorderGroup group in list.groups) {
        for (final ReorderItem item in group.items) {
          if (item.productId == productId) return item;
        }
      }
      return null;
    }

    PurchaseSupplierRef? supplierOf(ReorderList list, String productId) => list
        .groups
        .firstWhere(
          (ReorderGroup g) =>
              g.items.any((ReorderItem i) => i.productId == productId),
        )
        .supplier;

    test(
      'lists what is at the default minimum, minus what is coming',
      () async {
        final ReorderList list =
            (await repository.getReorderList()).valueOrNull!;

        expect(list.threshold, 5);
        // Billetera de cuero: 1 left, 5 coming from the confirmed order.
        final ReorderItem wallet = find(list, 'p-014')!;
        expect(wallet.quantity, 1);
        expect(wallet.minStock, 5);
        expect(wallet.minFromBusiness, isTrue);
        expect(wallet.incoming, 5);
        expect(wallet.suggestedQuantity, 4);
        expect(wallet.lastUnitCost, lessThan(48));
        expect(supplierOf(list, 'p-014')?.name, 'Importadora Illimani');
        // Nothing above its minimum.
        for (final ReorderGroup group in list.groups) {
          for (final ReorderItem item in group.items) {
            expect(item.quantity, lessThanOrEqualTo(item.minStock));
          }
        }
        // Without supplier last.
        expect(
          list.groups.indexWhere((ReorderGroup g) => g.supplier == null),
          anyOf(-1, list.groups.length - 1),
        );
      },
    );

    test('an own minimum puts a product in the list, and null takes it '
        'back to the default', () async {
      expect(
        find((await repository.getReorderList()).valueOrNull!, 'p-008'),
        isNull,
      );

      await repository.setMinStock(const <MinStockChange>[
        MinStockChange(productId: 'p-008', minStock: 20),
      ]);
      final ReorderItem cap = find(
        (await repository.getReorderList()).valueOrNull!,
        'p-008',
      )!;
      expect(cap.minStock, 20);
      expect(cap.minFromBusiness, isFalse);
      expect(cap.suggestedQuantity, 40 - cap.quantity);
      final Product product = (await catalog.fetchProducts()).firstWhere(
        (Product p) => p.id == 'p-008',
      );
      expect(product.minStock, 20);
      expect(product.stockLevel, StockLevel.low);

      await repository.setMinStock(const <MinStockChange>[
        MinStockChange(productId: 'p-008', minStock: null),
      ]);
      expect(
        find((await repository.getReorderList()).valueOrNull!, 'p-008'),
        isNull,
      );
    });

    test('a product with variants needs the variant', () async {
      final Product withVariants = (await catalog.fetchProducts()).firstWhere(
        (Product p) => p.hasVariants,
      );

      final Result<void> missing = await repository.setMinStock(
        <MinStockChange>[
          MinStockChange(productId: withVariants.id, minStock: 3),
        ],
      );
      expect(missing.failureOrNull?.code, FailureCode.variantNotFound);

      final String variantId = withVariants.variants.first.id;
      await repository.setMinStock(<MinStockChange>[
        MinStockChange(
          productId: withVariants.id,
          variantId: variantId,
          minStock: 1000,
        ),
      ]);
      final ReorderItem item = (await repository.getReorderList())
          .valueOrNull!
          .groups
          .expand((ReorderGroup g) => g.items)
          .firstWhere((ReorderItem i) => i.variantId == variantId);
      expect(item.minStock, 1000);
      expect(item.variantLabel, withVariants.variants.first.label);
    });
  });

  group('ReorderCubit', () {
    late DemoExternalLauncher launcher;
    late ReorderCubit cubit;

    setUp(() {
      launcher = DemoExternalLauncher();
      cubit = ReorderCubit(
        branchId: 'c1',
        getReorderList: GetReorderList(_FixedRepository()),
        launcher: launcher,
      );
    });

    tearDown(() => cubit.close());

    test('starts with every item chosen at its suggested quantity', () async {
      await cubit.load();

      expect(cubit.state.status, ReorderStatus.ready);
      expect(cubit.state.quantities, <String, int>{
        'p1:v-m': 6,
        'p2:': 9,
        'p3:': 4,
      });
      final ReorderGroup andina = cubit.state.list!.groups.first;
      expect(cubit.state.selectedIn(andina), 2);
    });

    test('quantities and choices change the draft', () async {
      await cubit.load();
      final ReorderGroup andina = cubit.state.list!.groups.first;
      final ReorderItem polera = andina.items.first;
      final ReorderItem wallet = andina.items.last;

      cubit
        ..quantityChanged(polera, 12)
        ..toggled(wallet);
      expect(cubit.state.isSelected(wallet), isFalse);
      final PurchaseOrderDraft draft = cubit.draftFor(andina);
      expect(draft.branchId, 'c1');
      expect(draft.supplierId, 'su1');
      expect(draft.lines.single.quantity, 12);

      cubit
        ..toggled(wallet)
        ..quantityChanged(polera, -3);
      expect(cubit.state.quantityOf(wallet), 9);
      expect(cubit.state.quantityOf(polera), 0);

      // A reload keeps what was chosen.
      await cubit.load();
      expect(cubit.state.quantityOf(polera), 0);
    });

    test('sends the order to the supplier by WhatsApp, or shares it', () async {
      await cubit.load();
      final AppLocalizations l10n = lookupAppLocalizations(const Locale('es'));
      final ReorderGroup andina = cubit.state.list!.groups.first;
      final String message = reorderMessage(
        l10n,
        andina,
        cubit.state.quantities,
      );

      expect(message, contains('Hola Distribuidora Andina'));
      expect(message, contains('• 6 × Polera básica · M'));
      expect(message, contains('• 9 × Billetera de cuero'));

      expect(await cubit.share(andina, message), isNull);
      expect(launcher.requests.single, startsWith('whatsapp:71234500:'));

      final ReorderGroup unknown = cubit.state.list!.groups.last;
      await cubit.share(unknown, 'x');
      expect(launcher.requests.last, 'share:x');
    });

    test(
      'a failed first load is a failure; a later one keeps the list',
      () async {
        final _FixedRepository repository = _FixedRepository();
        final ReorderCubit failing = ReorderCubit(
          branchId: 'c1',
          getReorderList: GetReorderList(repository),
          launcher: launcher,
        );
        addTearDown(failing.close);

        repository.fail = true;
        await failing.load();
        expect(failing.state.status, ReorderStatus.failure);

        repository.fail = false;
        await failing.load();
        repository.fail = true;
        await failing.load();
        expect(failing.state.status, ReorderStatus.ready);
        expect(failing.state.failure, isNotNull);
        expect(failing.state.list, isNotNull);
      },
    );
  });
}

final class _CountingRepository implements StockAlertsRepository {
  int saves = 0;

  @override
  Future<Result<ReorderList>> getReorderList() async =>
      const Success<ReorderList>(
        ReorderList(threshold: 5, groups: <ReorderGroup>[]),
      );

  @override
  Future<Result<void>> setMinStock(List<MinStockChange> changes) async {
    saves++;
    return const Success<void>(null);
  }
}

/// The remote mapping of [reorderDto], without the network.
final class _FixedRepository implements StockAlertsRepository {
  bool fail = false;

  @override
  Future<Result<ReorderList>> getReorderList() async {
    if (fail) {
      return const Failed<ReorderList>(
        UnexpectedFailure(FailureCode.networkUnavailable),
      );
    }
    final FakeAdapter adapter = FakeAdapter((_) => ok(reorderDto()));
    return RemoteStockAlertsRepository(client: await fakeClient(adapter))
        .getReorderList();
  }

  @override
  Future<Result<void>> setMinStock(List<MinStockChange> changes) async =>
      const Success<void>(null);
}
