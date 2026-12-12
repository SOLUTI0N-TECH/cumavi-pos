import 'dart:convert';

import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/services/external_launcher.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/datasources/in_memory_cash_register_data_source.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/repositories/cash_register_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_movement.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/repositories/cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/datasources/in_memory_product_data_source.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/repositories/product_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/repositories/product_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/usecases/find_product_by_code.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/usecases/get_products.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/datasources/in_memory_inventory_data_source.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/repositories/inventory_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/data/in_memory_payment_method_repository.dart';
import 'package:cumavi_pos_mobile/features/payment_methods/domain/usecases/payment_method_usecases.dart';
import 'package:cumavi_pos_mobile/features/purchases/data/purchase_order_repositories.dart';
import 'package:cumavi_pos_mobile/features/purchases/data/supplier_repositories.dart';
import 'package:cumavi_pos_mobile/features/purchases/domain/purchase_orders.dart';
import 'package:cumavi_pos_mobile/features/purchases/domain/suppliers.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/payables_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_detail_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_form_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_orders_cubit.dart';
import 'package:cumavi_pos_mobile/features/purchases/presentation/purchase_view_data.dart';
import 'package:cumavi_pos_mobile/features/sales/data/datasources/in_memory_sales_data_source.dart';
import 'package:cumavi_pos_mobile/features/sales/data/repositories/sales_repository_impl.dart';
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

const PaymentMethod cashMethod = PaymentMethod(
  id: 'pm-cash',
  name: 'Efectivo',
  type: PaymentMethodType.cash,
);
const PaymentMethod qrMethod = PaymentMethod(
  id: 'pm-qr',
  name: 'QR',
  type: PaymentMethodType.qr,
  requiresReference: true,
);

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

  group('PayPurchase', () {
    final PurchaseOrder order = PurchaseOrder(
      id: 'po1',
      number: 1,
      displayNumber: 'OC-0001',
      status: PurchaseStatus.confirmed,
      supplier: const PurchaseSupplierRef(id: 'su1', name: 'Andina'),
      branchId: 'c1',
      branchName: 'Sopocachi',
      total: 100,
      createdAt: DateTime(2026, 12),
      paidAmount: 40,
      balance: 60,
    );

    test('above zero, within the balance, with its reference', () {
      expect(
        PayPurchase.validate(
          order,
          const PurchasePaymentDraft(method: cashMethod, amount: 0),
        ),
        FailureCode.invalidCashMovementAmount,
      );
      expect(
        PayPurchase.validate(
          order,
          const PurchasePaymentDraft(method: cashMethod, amount: 60.01),
        ),
        FailureCode.paymentExceedsDue,
      );
      expect(
        PayPurchase.validate(
          order,
          const PurchasePaymentDraft(
            method: qrMethod,
            amount: 60,
            reference: '  ',
          ),
        ),
        FailureCode.paymentReferenceRequired,
      );
      expect(
        PayPurchase.validate(
          order,
          const PurchasePaymentDraft(method: cashMethod, amount: 60),
        ),
        isNull,
      );
    });
  });

  group('in the demo', () {
    late ProductRepository products;
    late InMemorySupplierRepository suppliers;
    late PurchaseOrderRepository orders;
    late CashRegisterRepository cash;

    setUp(() {
      final InMemorySessionStore session = InMemorySessionStore();
      cash = CashRegisterRepositoryImpl(
        dataSource: InMemoryCashRegisterDataSource(latency: Duration.zero),
        sessionRepository: session,
        salesRepository: SalesRepositoryImpl(
          dataSource: InMemorySalesDataSource(latency: Duration.zero),
          sessionRepository: session,
        ),
      );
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
        cash: cash,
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

    test('pays in parts; more than the balance is refused', () async {
      final PurchaseOrder order = (await orders.getOrder('purchase-seed-2'))
          .valueOrNull!;
      expect(order.balance, 550);
      expect(order.canPay, isTrue);

      final PurchaseOrder partial = (await PayPurchase(orders)((
        order: order,
        draft: const PurchasePaymentDraft(
          method: qrMethod,
          amount: 50,
          reference: ' QR-1 ',
          note: '  ',
        ),
      ))).valueOrNull!;
      expect(partial.paymentStatus, PurchasePaymentStatus.partial);
      expect(partial.balance, 500);
      expect(partial.payments.last.reference, 'QR-1');
      expect(partial.payments.last.note, isNull);
      expect(partial.payments.last.fromCash, isFalse);

      expect(
        codeOf(
          await orders.pay(
            order.id,
            const PurchasePaymentDraft(method: cashMethod, amount: 500.01),
          ),
        ),
        FailureCode.paymentExceedsDue,
      );
      final PurchaseOrder paid = (await PayPurchase(orders)((
        order: partial,
        draft: const PurchasePaymentDraft(method: cashMethod, amount: 500),
      ))).valueOrNull!;
      expect(paid.paymentStatus, PurchasePaymentStatus.paid);
      expect(paid.canPay, isFalse);
      expect(
        codeOf(
          await orders.pay(
            'purchase-seed-3',
            const PurchasePaymentDraft(method: cashMethod, amount: 1),
          ),
        ),
        FailureCode.invalidPurchaseTransition,
        reason: 'a draft is not paid',
      );
    });

    test('paying from the drawer takes the cash out of it', () async {
      final double before =
          (await cash.getCloseSummary()).valueOrNull!.expectedAmount!;
      final PurchaseOrder order = (await orders.getOrder('purchase-seed-2'))
          .valueOrNull!;

      final PurchaseOrder paid = (await PayPurchase(orders)((
        order: order,
        draft: const PurchasePaymentDraft(
          method: cashMethod,
          amount: 50,
          fromCashSessionId: 'open-session',
        ),
      ))).valueOrNull!;

      expect(paid.payments.last.fromCash, isTrue);
      expect(
        (await cash.getCloseSummary()).valueOrNull!.expectedAmount,
        before - 50,
      );
      final CashMovement out = (await cash.getMovements()).valueOrNull!
          .firstWhere(
            (CashMovement m) => m.reason == CashMovementReason.supplierPayment,
          );
      expect(out.amount, 50);
      expect(out.description, 'Pago OC-0002 · Importadora Illimani');
    });

    test('what is owed: overdue first, by supplier', () async {
      final Payables payables = (await GetPayables(orders)(null)).valueOrNull!;

      // OC-0001: 12 × 38 + 10 × 28 − 200 paid; OC-0002: 330 + 240 − 20.
      expect(payables.total, 536 + 550);
      expect(payables.overdue, 536);
      expect(
        payables.orders.map((PayableOrder p) => p.order.displayNumber),
        <String>['OC-0001', 'OC-0002'],
      );
      expect(payables.orders.first.overdue, isTrue);
      expect(
        payables.suppliers.map((PayableSupplier s) => s.supplier.name),
        <String>['Importadora Illimani', 'Distribuidora Andina'],
      );
      expect(payables.suppliers.last.overdue, 536);

      final Payables andina = (await GetPayables(orders)('supplier-1'))
          .valueOrNull!;
      expect(andina.orders.single.order.id, 'purchase-seed-1');

      final PayablesCubit cubit = PayablesCubit(
        getPayables: GetPayables(orders),
      );
      await cubit.load();
      expect(cubit.state.status, PayablesStatus.ready);
      expect(cubit.state.payables, payables);
      await cubit.close();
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

    test('pays with its id, from the drawer, and maps the payments', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          ...orderDto(),
          'paymentStatus': 'partial',
          'paidAmount': 50,
          'balance': 150,
          'payments': <Object?>[
            <String, Object?>{
              'id': 'pay1',
              'paidAt': '2026-12-03T10:00:00.000Z',
              'amount': 50,
              'method': <String, Object?>{
                'id': 'pm-cash',
                'name': 'Efectivo',
                'isCash': true,
              },
              'reference': null,
              'note': null,
              'paidBy': <String, Object?>{'id': 'u1', 'name': 'Ana Choque'},
              'fromCash': true,
            },
          ],
        }),
      );
      final RemotePurchaseOrderRepository repository =
          RemotePurchaseOrderRepository(client: await fakeClient(adapter));

      final PurchaseOrder order = (await repository.pay(
        'po1',
        const PurchasePaymentDraft(
          method: cashMethod,
          amount: 50,
          fromCashSessionId: 's1',
        ),
      )).valueOrNull!;

      final RequestOptions request = adapter.requests.single;
      final Map<String, Object?> body =
          jsonDecode(jsonEncode(request.data)) as Map<String, Object?>;
      expect(request.uri.path, '/v1/purchase-orders/po1/payments');
      expect(request.headers['Idempotency-Key'], body['id']);
      expect(body, <String, Object?>{
        'id': body['id'],
        'paymentMethodId': 'pm-cash',
        'amount': 50.0,
        'fromCashSessionId': 's1',
      });
      expect(order.paymentStatus, PurchasePaymentStatus.partial);
      expect(order.payments.single.methodName, 'Efectivo');
      expect(order.payments.single.fromCash, isTrue);
      expect(order.payments.single.paidByName, 'Ana Choque');
    });

    test('maps what is owed', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'total': 200,
          'overdue': 200,
          'suppliers': <Object?>[
            <String, Object?>{
              'supplier': <String, Object?>{
                'id': 'su1',
                'name': 'Distribuidora Andina',
                'phone': null,
              },
              'balance': 200,
              'overdue': 200,
              'orderCount': 1,
            },
          ],
          'orders': <Object?>[
            <String, Object?>{...orderDto(withDetail: false), 'overdue': true},
          ],
        }),
      );
      final RemotePurchaseOrderRepository repository =
          RemotePurchaseOrderRepository(client: await fakeClient(adapter));

      final Payables payables = (await repository.getPayables(
        supplierId: 'su1',
      )).valueOrNull!;

      expect(adapter.requests.single.uri.path, '/v1/payables');
      expect(adapter.requests.single.uri.queryParameters, <String, String>{
        'supplierId': 'su1',
      });
      expect(payables.total, 200);
      expect(payables.suppliers.single.orderCount, 1);
      expect(payables.orders.single.overdue, isTrue);
      expect(payables.orders.single.order.balance, 200);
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

    test('a new order may start from a draft (the reorder list)', () async {
      final ProductRepository products = ProductRepositoryImpl(
        InMemoryProductDataSource(latency: Duration.zero),
      );
      const PurchaseOrderDraft initial = PurchaseOrderDraft(
        supplierId: 'supplier-2',
        supplierName: 'Importadora Illimani',
        branchId: 'branch-1',
        lines: <PurchaseDraftLine>[
          PurchaseDraftLine(
            productId: 'p-014',
            productName: 'Billetera de cuero',
            quantity: 4,
            unitCost: 46,
          ),
        ],
      );
      final PurchaseFormCubit cubit = PurchaseFormCubit(
        branchId: 'branch-1',
        initialDraft: initial,
        getPurchaseOrder: GetPurchaseOrder(orders),
        savePurchaseOrder: SavePurchaseOrder(orders),
        getProductPage: GetProductPage(products),
        findProductByCode: FindProductByCode(products),
      );
      addTearDown(cubit.close);

      await cubit.load();

      expect(cubit.state.isEditing, isFalse);
      expect(cubit.state.draft, initial);
      expect(cubit.state.canSubmit, isTrue);
      await cubit.submit();
      expect(cubit.state.status, PurchaseFormStatus.saved);
      expect(cubit.state.saved?.supplier.name, 'Importadora Illimani');
      expect(cubit.state.saved?.lines.single.quantityOrdered, 4);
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
        payPurchase: PayPurchase(orders),
        getPaymentMethods: GetPaymentMethods(
          InMemoryPaymentMethodRepository(latency: Duration.zero),
        ),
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
