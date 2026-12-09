import 'dart:convert';

import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/services/external_launcher.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/datasources/in_memory_product_data_source.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/repositories/product_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/repositories/product_repository.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/datasources/in_memory_inventory_data_source.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/repositories/inventory_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/purchases/data/purchase_order_repositories.dart';
import 'package:cumavi_pos_mobile/features/purchases/data/supplier_repositories.dart';
import 'package:cumavi_pos_mobile/features/purchases/domain/purchase_orders.dart';
import 'package:cumavi_pos_mobile/features/purchases/domain/suppliers.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_detail_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_orders_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_view_data.dart';
import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import '../../helpers/fake_api.dart';

Map<String, Object?> orderDto({
  String status = 'partiallyReceived',
  bool withDetail = true,
}) => <String, Object?>{
  'id': 'po1',
  'number': 7,
  'displayNumber': 'OC-0007',
  'status': status,
  'paymentStatus': 'unpaid',
  'closedWithPending': false,
  'branch': <String, Object?>{'id': 'c1', 'name': 'Sopocachi'},
  'supplier': <String, Object?>{
    'id': 'su1',
    'name': 'Distribuidora Andina',
    'phone': '71234500',
  },
  'expectedDate': '2026-12-20',
  'dueDate': null,
  'total': 200,
  'receivedAmount': 120,
  'paidAmount': 0,
  'amountDue': 200,
  'balance': 200,
  'lineCount': 1,
  'unitsOrdered': 10,
  'unitsReceived': 6,
  'createdAt': '2026-12-01T12:00:00.000Z',
  if (withDetail) ...<String, Object?>{
    'subtotal': 200,
    'discountAmount': 0,
    'taxAmount': 0,
    'note': null,
    'cancelReason': null,
    'createdBy': <String, Object?>{'id': 'u1', 'name': 'Ana Choque'},
    'confirmedAt': '2026-12-01T12:05:00.000Z',
    'cancelledAt': null,
    'lines': <Object?>[
      <String, Object?>{
        'id': 'l1',
        'productId': 'p1',
        'variantId': 'v1',
        'productName': 'Polera básica',
        'variantLabel': 'M',
        'quantityOrdered': 10,
        'quantityReceived': 6,
        'quantityPending': 4,
        'unitCost': 20,
        'discountAmount': 0,
        'lineTotal': 200,
        'effectiveUnitCost': 20,
      },
    ],
    'receipts': <Object?>[
      <String, Object?>{
        'id': 'r1',
        'receivedAt': '2026-12-02T15:00:00.000Z',
        'receivedBy': <String, Object?>{'id': 'u2', 'name': 'Luis'},
        'note': null,
        'lines': <Object?>[
          <String, Object?>{'orderLineId': 'l1', 'quantity': 6, 'unitCost': 20},
        ],
      },
    ],
  },
};

PurchaseDraftLine draftLine({
  String productId = 'p-008',
  int quantity = 10,
  double unitCost = 20,
  double discount = 0,
}) => PurchaseDraftLine(
  productId: productId,
  productName: 'Gorra trucker blanca',
  quantity: quantity,
  unitCost: unitCost,
  discountAmount: discount,
);

PurchaseOrderDraft draft({
  String? supplierId = 'supplier-2',
  List<PurchaseDraftLine>? lines,
  double discount = 0,
  double tax = 0,
}) => PurchaseOrderDraft(
  supplierId: supplierId,
  branchId: '',
  discountAmount: discount,
  taxAmount: tax,
  lines: lines ?? <PurchaseDraftLine>[draftLine()],
);

FailureCode? codeOf(Result<Object?> result) => result.failureOrNull?.code;

void main() {
  setUpAll(() => initializeDateFormatting('es_BO'));

  group('PurchaseTotals', () {
    test('spreads the discount and the tax by largest remainder', () {
      final PurchaseTotals totals = PurchaseTotals.of(
        draft(
          lines: <PurchaseDraftLine>[
            draftLine(),
            draftLine(productId: 'p-006', quantity: 5, unitCost: 10),
          ],
          discount: 25,
          tax: 2.5,
        ),
      );

      expect(totals.subtotal, 25000);
      expect(totals.total, 25000 - 2500 + 250);
      // 200 − 20 + 2 and 50 − 5 + 0.50.
      expect(totals.allocated, <int>[18200, 4550]);
      expect(totals.effectiveUnitCost(0, 10), 18.2);
      expect(totals.effectiveUnitCost(1, 5), 9.1);
    });

    test('a tie goes to the first line', () {
      expect(PurchaseTotals.prorate(1, <int>[100, 100]), <int>[1, 0]);
      expect(PurchaseTotals.prorate(0, <int>[100, 100]), <int>[0, 0]);
    });
  });

  group('SavePurchaseOrder', () {
    test('needs a supplier, products, units, costs and discounts in range', () {
      expect(
        SavePurchaseOrder.validate(draft(supplierId: null)),
        FailureCode.purchaseSupplierRequired,
      );
      expect(
        SavePurchaseOrder.validate(draft(lines: <PurchaseDraftLine>[])),
        FailureCode.emptyGoodsReceipt,
      );
      expect(
        SavePurchaseOrder.validate(
          draft(lines: <PurchaseDraftLine>[draftLine(quantity: 0)]),
        ),
        FailureCode.invalidStockQuantity,
      );
      expect(
        SavePurchaseOrder.validate(
          draft(lines: <PurchaseDraftLine>[draftLine(unitCost: -1)]),
        ),
        FailureCode.negativeCostPrice,
      );
      expect(
        SavePurchaseOrder.validate(
          draft(lines: <PurchaseDraftLine>[draftLine(discount: 201)]),
        ),
        FailureCode.invalidDiscount,
      );
      expect(
        SavePurchaseOrder.validate(draft(discount: 200.01)),
        FailureCode.invalidDiscount,
      );
      expect(SavePurchaseOrder.validate(draft(discount: 200)), isNull);
    });
  });

  group('in the demo', () {
    late ProductRepository products;
    late InMemorySupplierRepository suppliers;
    late PurchaseOrderRepository orders;

    setUp(() {
      final InMemoryProductDataSource catalog = InMemoryProductDataSource(
        latency: Duration.zero,
      );
      products = ProductRepositoryImpl(catalog);
      suppliers = InMemorySupplierRepository(latency: Duration.zero);
      orders = InMemoryPurchaseOrderRepository(
        session: InMemorySessionStore(),
        suppliers: suppliers,
        inventory: InventoryRepositoryImpl(
          dataSource: InMemoryInventoryDataSource(
            products: catalog,
            latency: Duration.zero,
          ),
          sessionRepository: InMemorySessionStore(),
        ),
        latency: Duration.zero,
      );
    });

    Future<int> stockOf(String id) async =>
        (await products.getProductById(id)).valueOrNull!.stockQuantity;

    test('lists newest first and by status', () async {
      final PurchaseOrderPage all = (await GetPurchaseOrders(orders)((
        filter: PurchaseListFilter.all,
        cursor: null,
      ))).valueOrNull!;
      final PurchaseOrderPage pending = (await GetPurchaseOrders(orders)((
        filter: PurchaseListFilter.pending,
        cursor: null,
      ))).valueOrNull!;

      expect(all.items.map((PurchaseOrder o) => o.displayNumber), <String>[
        'OC-0003',
        'OC-0002',
        'OC-0001',
      ]);
      expect(all.items.first.lines, isEmpty, reason: 'lists bring headers');
      expect(pending.items.map((PurchaseOrder o) => o.status), <PurchaseStatus>[
        PurchaseStatus.confirmed,
        PurchaseStatus.partiallyReceived,
      ]);
    });

    test(
      '10 u × Bs 20: 6 arrive, 5 more is too many, closing owes the 6',
      () async {
        final int before = await stockOf('p-008');
        final PurchaseOrder confirmed = (await SavePurchaseOrder(orders)((
          id: null,
          draft: draft(),
          confirm: true,
        ))).valueOrNull!;
        expect(confirmed.status, PurchaseStatus.confirmed);
        expect(confirmed.total, 200);
        expect(confirmed.supplier.name, 'Importadora Illimani');

        final String lineId = confirmed.lines.single.id;
        final PurchaseOrder partial = (await ReceivePurchase(orders)((
          order: confirmed,
          quantities: <String, int>{lineId: 6},
          note: null,
        ))).valueOrNull!;
        expect(partial.status, PurchaseStatus.partiallyReceived);
        expect(partial.lines.single.quantityPending, 4);
        expect(partial.receivedAmount, 120);
        expect(partial.receipts.single.units, 6);
        expect(await stockOf('p-008'), before + 6);

        expect(
          codeOf(
            await ReceivePurchase(orders)((
              order: partial,
              quantities: <String, int>{lineId: 5},
              note: null,
            )),
          ),
          FailureCode.receiveQuantityExceeded,
        );
        expect(
          codeOf(await orders.receive(confirmed.id, <String, int>{lineId: 5})),
          FailureCode.receiveQuantityExceeded,
          reason: 'the repository checks it too',
        );
        expect(
          codeOf(await orders.update(confirmed.id, draft())),
          FailureCode.invalidPurchaseTransition,
        );

        final PurchaseOrder closed = (await CancelPurchaseOrder(orders)((
          id: confirmed.id,
          reason: ' Ya no tienen stock ',
        ))).valueOrNull!;
        expect(closed.status, PurchaseStatus.received);
        expect(closed.closedWithPending, isTrue);
        expect(closed.amountDue, 120);
        expect(closed.cancelReason, 'Ya no tienen stock');
        expect(closed.canReceive, isFalse);
      },
    );

    test('a draft is edited and cancelled; it owes nothing', () async {
      final PurchaseOrder saved = (await SavePurchaseOrder(orders)((
        id: null,
        draft: draft(),
        confirm: false,
      ))).valueOrNull!;
      final PurchaseOrder edited = (await SavePurchaseOrder(orders)((
        id: saved.id,
        draft: draft(lines: <PurchaseDraftLine>[draftLine(quantity: 3)]),
        confirm: false,
      ))).valueOrNull!;
      expect(edited.unitsOrdered, 3);
      expect(edited.displayNumber, saved.displayNumber);

      final PurchaseOrder cancelled = (await orders.cancel(saved.id))
          .valueOrNull!;
      expect(cancelled.status, PurchaseStatus.cancelled);
      expect(cancelled.amountDue, 0);
      expect(
        codeOf(await orders.confirm(saved.id)),
        FailureCode.invalidPurchaseTransition,
      );
    });

    test('an inactive supplier is not usable', () async {
      final Supplier lacteos = suppliers.find('supplier-3')!;
      await suppliers.update(
        lacteos.id,
        SupplierDraft(name: lacteos.name, isActive: false),
      );

      expect(
        codeOf(await orders.create(draft(supplierId: 'supplier-3'))),
        FailureCode.supplierInactive,
      );
      expect(
        codeOf(await orders.getOrder('nope')),
        FailureCode.purchaseOrderNotFound,
      );
    });
  });

  group('against the API', () {
    test('lists by status and cursor, and maps the summary', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'items': <Object?>[orderDto(withDetail: false)],
          'nextCursor': 'next',
        }),
      );
      final RemotePurchaseOrderRepository repository =
          RemotePurchaseOrderRepository(client: await fakeClient(adapter));

      final PurchaseOrderPage page = (await repository.getOrders(
        statuses: PurchaseListFilter.pending.statuses,
        cursor: 'abc',
      )).valueOrNull!;

      final PurchaseOrder order = page.items.single;
      expect(order.status, PurchaseStatus.partiallyReceived);
      expect(order.supplier.phone, '71234500');
      expect(order.expectedDate, DateTime(2026, 12, 20));
      expect(order.unitsReceived, 6);
      expect(page.nextCursor, 'next');
      expect(adapter.requests.single.uri.path, '/v1/purchase-orders');
      expect(adapter.requests.single.uri.queryParameters, <String, String>{
        'status': 'confirmed,partiallyReceived',
        'cursor': 'abc',
      });
    });

    test('maps the lines and the deliveries', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(orderDto()),
      );
      final RemotePurchaseOrderRepository repository =
          RemotePurchaseOrderRepository(client: await fakeClient(adapter));

      final PurchaseOrder order = (await repository.getOrder('po1'))
          .valueOrNull!;

      expect(order.lines.single.displayName, 'Polera básica · M');
      expect(order.lines.single.quantityPending, 4);
      expect(order.receipts.single.receivedByName, 'Luis');
      expect(order.receipts.single.lines, <String, int>{'l1': 6});
      expect(order.createdByName, 'Ana Choque');
    });

    test('creates with its id, branch and dates', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(orderDto(status: 'draft'), status: 201),
      );
      final RemotePurchaseOrderRepository repository =
          RemotePurchaseOrderRepository(client: await fakeClient(adapter));

      await repository.create(
        PurchaseOrderDraft(
          supplierId: 'su1',
          branchId: 'c1',
          expectedDate: DateTime(2026, 12, 20),
          discountAmount: 5,
          lines: <PurchaseDraftLine>[draftLine(discount: 2)],
        ),
      );

      final RequestOptions request = adapter.requests.single;
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(request.data)) as Map<String, Object?>;
      expect(request.uri.path, '/v1/purchase-orders');
      expect(request.headers['Idempotency-Key'], body['id']);
      expect(body['branchId'], 'c1');
      expect(body['expectedDate'], '2026-12-20');
      expect(body['dueDate'], isNull);
      expect(body['discountAmount'], 5);
      expect(body['lines'], <Object?>[
        <String, Object?>{
          'productId': 'p-008',
          'quantity': 10,
          'unitCost': 20.0,
          'discountAmount': 2.0,
        },
      ]);
    });

    test('confirms, receives and cancels with idempotency keys', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(orderDto()),
      );
      final RemotePurchaseOrderRepository repository =
          RemotePurchaseOrderRepository(client: await fakeClient(adapter));

      await repository.confirm('po1');
      await repository.receive('po1', <String, int>{'l1': 4}, note: 'Caja 2');
      await repository.cancel('po1', reason: 'Sin stock');

      expect(adapter.requests.map((RequestOptions r) => r.uri.path), <String>[
        '/v1/purchase-orders/po1/confirm',
        '/v1/purchase-orders/po1/receipts',
        '/v1/purchase-orders/po1/cancel',
      ]);
      for (final RequestOptions request in adapter.requests) {
        expect(request.headers['Idempotency-Key'], isNotNull);
      }
      final Map<String, Object?> receipt = jsonDecode(
        jsonEncode(adapter.requests[1].data),
      ) as Map<String, Object?>;
      expect(adapter.requests[1].headers['Idempotency-Key'], receipt['id']);
      expect(receipt['lines'], <Object?>[
        <String, Object?>{'orderLineId': 'l1', 'quantity': 4},
      ]);
      expect(receipt['note'], 'Caja 2');
      expect(
        (adapter.requests[2].data as Map<String, Object?>)['reason'],
        'Sin stock',
      );
    });

    test('the purchase codes are conflicts or not found', () async {
      for (final (int status, String code, Type failure)
          in <(int, String, Type)>[
            (409, 'invalidPurchaseTransition', ConflictFailure),
            (409, 'receiveQuantityExceeded', ConflictFailure),
            (409, 'paymentExceedsDue', ConflictFailure),
            (404, 'purchaseOrderNotFound', NotFoundFailure),
          ]) {
        final FakeAdapter adapter = FakeAdapter(
          (RequestOptions request) => json(status, <String, Object?>{
            'ok': false,
            'statusCode': status,
            'code': code,
            'message': code,
          }),
        );
        final RemotePurchaseOrderRepository repository =
            RemotePurchaseOrderRepository(client: await fakeClient(adapter));

        final Result<PurchaseOrder> result = await repository.confirm('po1');

        expect(result.failureOrNull.runtimeType, failure);
        expect(result.failureOrNull?.code.name, code);
      }
    });
  });

  group('cubits', () {
    late PurchaseOrderRepository orders;

    setUp(() {
      final InMemoryProductDataSource catalog = InMemoryProductDataSource(
        latency: Duration.zero,
      );
      orders = InMemoryPurchaseOrderRepository(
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
      );
    });

    test('the list filters by status', () async {
      final PurchaseOrdersCubit cubit = PurchaseOrdersCubit(
        getPurchaseOrders: GetPurchaseOrders(orders),
      );
      await cubit.load();
      expect(cubit.state.orders, hasLength(3));

      await cubit.filterChanged(PurchaseListFilter.drafts);

      expect(cubit.state.status, PurchaseOrdersStatus.ready);
      expect(cubit.state.orders.single.displayNumber, 'OC-0003');
      await cubit.close();
    });

    test('receiving starts at what is pending and stays within it', () async {
      final ReceivePurchaseCubit cubit = ReceivePurchaseCubit(
        orderId: 'purchase-seed-1',
        getPurchaseOrder: GetPurchaseOrder(orders),
        receivePurchase: ReceivePurchase(orders),
      );
      await cubit.load();
      expect(cubit.state.quantities, <String, int>{
        'purchase-seed-1-line-1': 6,
      });

      cubit
        ..quantityChanged('purchase-seed-1-line-1', 7)
        ..quantityChanged('purchase-seed-1-line-1', 2);
      expect(cubit.state.totalUnits, 2);

      await cubit.submit();

      expect(cubit.state.status, ReceivePurchaseStatus.saved);
      expect(cubit.state.order!.lines.first.quantityReceived, 8);
      expect(cubit.state.order!.status, PurchaseStatus.partiallyReceived);
      await cubit.close();
    });

    test('the order goes to the supplier by WhatsApp, as text', () async {
      final DemoExternalLauncher launcher = DemoExternalLauncher();
      final PurchaseDetailCubit cubit = PurchaseDetailCubit(
        orderId: 'purchase-seed-2',
        getPurchaseOrder: GetPurchaseOrder(orders),
        confirmPurchaseOrder: ConfirmPurchaseOrder(orders),
        cancelPurchaseOrder: CancelPurchaseOrder(orders),
        launcher: launcher,
      );
      await cubit.load();
      final AppLocalizations l10n = lookupAppLocalizations(const Locale('es'));
      final String message = purchaseOrderMessage(l10n, cubit.state.order!);

      expect(await cubit.share(message), isNull);

      expect(launcher.requests.single, startsWith('whatsapp:76598011:'));
      expect(message, contains('*Orden de compra OC-0002*'));
      expect(message, contains('Proveedor: Importadora Illimani'));
      expect(message, contains('6 × Lentes de sol clásicos — Bs'));
      expect(message, contains('Descuento: − Bs'));
      await cubit.close();
    });
  });
}
