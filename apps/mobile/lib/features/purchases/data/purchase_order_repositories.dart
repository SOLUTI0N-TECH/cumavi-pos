import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/exceptions.dart';
import '../../../core/error/failure.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../../auth/domain/entities/membership.dart';
import '../../auth/domain/repositories/session_repository.dart';
import '../../cash_register/domain/entities/cash_movement.dart';
import '../../cash_register/domain/repositories/cash_register_repository.dart';
import '../../catalog/data/datasources/catalog_seed_data.dart';
import '../../catalog/domain/entities/product.dart';
import '../../catalog/domain/entities/product_variant.dart';
import '../../inventory/domain/entities/stock_movement.dart';
import '../../inventory/domain/repositories/inventory_repository.dart';
import '../domain/purchase_orders.dart';
import '../domain/suppliers.dart';

/// Incoming units and the last purchase of a product or variant.
typedef PurchaseHint = ({
  int incoming,
  PurchaseSupplierRef supplier,
  double unitCost,
  DateTime purchasedAt,
});

/// Demo purchase orders, kept in memory with the backend's rules (totals,
/// statuses, partial receipts). The demo has a single stock: receiving
/// records `purchase` movements on it; the product cost stays as it is,
/// like the demo "Ingreso". Paying from the drawer records a supplier
/// payment out of the demo's open cash session.
final class InMemoryPurchaseOrderRepository implements PurchaseOrderRepository {
  InMemoryPurchaseOrderRepository({
    required SessionRepository session,
    required SupplierRepository suppliers,
    required InventoryRepository inventory,
    CashRegisterRepository? cash,
    Duration? latency,
    DateTime Function()? clock,
  }) : _session = session,
       _suppliers = suppliers,
       _inventory = inventory,
       _cash = cash,
       _latency = latency ?? const Duration(milliseconds: 240),
       _clock = clock ?? DateTime.now {
    _orders.addAll(_seed(_clock()));
  }

  final SessionRepository _session;
  final SupplierRepository _suppliers;
  final InventoryRepository _inventory;
  final CashRegisterRepository? _cash;
  final Duration _latency;
  final DateTime Function() _clock;
  final List<_Order> _orders = <_Order>[];
  int _sequence = 0;

  /// Orders per page, like the backend's default.
  static const int pageSize = 30;

  BranchRef get _active =>
      _session.activeBranch ??
      _session.activeMembership?.branches.firstOrNull ??
      const BranchRef(id: 'branch-1', name: 'Sopocachi', code: 'C1');

  String get _userName {
    final String name = _session.currentCashierName;
    return name.isEmpty ? 'Demo' : name;
  }

  @override
  Future<Result<PurchaseOrderPage>> getOrders({
    Set<PurchaseStatus> statuses = const <PurchaseStatus>{},
    String? cursor,
  }) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final List<_Order> matches =
        _orders
            .where(
              (_Order o) => statuses.isEmpty || statuses.contains(o.status),
            )
            .toList()
          ..sort((_Order a, _Order b) => b.createdAt.compareTo(a.createdAt));
    final int start = int.tryParse(cursor ?? '') ?? 0;
    final int end = start + pageSize;
    return PurchaseOrderPage(
      items: <PurchaseOrder>[
        for (final _Order order in matches.skip(start).take(pageSize))
          order.toEntity(withDetail: false),
      ],
      nextCursor: matches.length > end ? '$end' : null,
    );
  });

  @override
  Future<Result<PurchaseOrder>> getOrder(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    return _find(id).toEntity();
  });

  @override
  Future<Result<PurchaseOrder>> create(PurchaseOrderDraft draft) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final PurchaseSupplierRef supplier = await _usableSupplier(
          draft.supplierId,
        );
        final BranchRef branch = _branch(draft.branchId);
        final int number = _orders.length + 1;
        final _Order order = _Order(
          id: 'purchase-${++_sequence}-${_clock().microsecondsSinceEpoch}',
          number: number,
          supplier: supplier,
          branch: branch,
          createdByName: _userName,
          createdAt: _clock(),
        ).._apply(draft);
        _orders.add(order);
        return order.toEntity();
      });

  @override
  Future<Result<PurchaseOrder>> update(String id, PurchaseOrderDraft draft) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final _Order order = _find(id);
        _expect(order, <PurchaseStatus>{PurchaseStatus.draft});
        order
          ..supplier = await _usableSupplier(draft.supplierId)
          ..branch = _branch(draft.branchId)
          .._apply(draft);
        return order.toEntity();
      });

  @override
  Future<Result<PurchaseOrder>> confirm(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final _Order order = _find(id);
    _expect(order, <PurchaseStatus>{PurchaseStatus.draft});
    if (order.lines.isEmpty) {
      throw const DataSourceException(FailureCode.emptyGoodsReceipt);
    }
    order
      ..status = PurchaseStatus.confirmed
      ..confirmedAt = _clock();
    return order.toEntity();
  });

  @override
  Future<Result<PurchaseOrder>> receive(
    String id,
    Map<String, int> quantities, {
    String? note,
  }) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final _Order order = _find(id);
    _expect(order, <PurchaseStatus>{
      PurchaseStatus.confirmed,
      PurchaseStatus.partiallyReceived,
    });
    if (order.branch.id != _active.id) {
      throw const DataSourceException(FailureCode.branchForbidden);
    }
    final Map<String, int> received = <String, int>{
      for (final MapEntry<String, int> entry in quantities.entries)
        if (entry.value > 0) entry.key: entry.value,
    };
    if (received.isEmpty) {
      throw const DataSourceException(FailureCode.emptyGoodsReceipt);
    }
    final List<PurchaseOrderLine> lines = order.toEntity().lines;
    for (final MapEntry<String, int> entry in received.entries) {
      final PurchaseOrderLine? line = lines
          .where((PurchaseOrderLine l) => l.id == entry.key)
          .firstOrNull;
      if (line == null) {
        throw const DataSourceException(FailureCode.validationFailed);
      }
      if (entry.value > line.quantityPending) {
        throw DataSourceException(
          FailureCode.receiveQuantityExceeded,
          details: <String, Object?>{
            'orderLineId': line.id,
            'pending': line.quantityPending,
          },
        );
      }
    }
    final Result<List<StockMovement>> moved = await _inventory.recordMovements(
      <StockMovementDraft>[
        for (final PurchaseOrderLine line in lines)
          if (received[line.id] case final int quantity)
            StockMovementDraft(
              productId: line.productId,
              variantId: line.variantId,
              delta: quantity,
              type: StockMovementType.purchase,
              unitCost: line.effectiveUnitCost,
              note: '${order.displayNumber} · ${order.supplier.name}',
            ),
      ],
    );
    if (moved case Failed<List<StockMovement>>(:final Failure failure)) {
      throw DataSourceException(failure.code, detail: failure.detail);
    }
    for (final _Line line in order.lines) {
      line.received += received[line.id] ?? 0;
    }
    order
      ..receipts.add(
        PurchaseReceipt(
          id: 'receipt-${++_sequence}',
          receivedAt: _clock(),
          receivedByName: _userName,
          note: note,
          lines: received,
        ),
      )
      ..status =
          order.lines.every((_Line line) => line.received >= line.quantity)
          ? PurchaseStatus.received
          : PurchaseStatus.partiallyReceived;
    return order.toEntity();
  });

  @override
  Future<Result<PurchaseOrder>> cancel(String id, {String? reason}) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final _Order order = _find(id);
        _expect(order, <PurchaseStatus>{
          PurchaseStatus.draft,
          PurchaseStatus.confirmed,
          PurchaseStatus.partiallyReceived,
        });
        final bool partial = order.status == PurchaseStatus.partiallyReceived;
        final PurchaseOrder after =
            (_Order.copyOf(order)
                  ..status = partial
                      ? PurchaseStatus.received
                      : PurchaseStatus.cancelled
                  ..closedWithPending = partial)
                .toEntity();
        if (order.paidAmount > after.amountDue + 0.001) {
          throw const DataSourceException(FailureCode.paymentExceedsDue);
        }
        order
          ..status = after.status
          ..closedWithPending = partial
          ..cancelReason = reason
          ..cancelledAt = _clock();
        return order.toEntity();
      });

  @override
  Future<Result<PurchaseOrder>> pay(String id, PurchasePaymentDraft draft) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final _Order order = _find(id);
        _expect(order, <PurchaseStatus>{
          PurchaseStatus.confirmed,
          PurchaseStatus.partiallyReceived,
          PurchaseStatus.received,
        });
        final int amount = (draft.amount * 100).round();
        if (amount <= 0) {
          throw const DataSourceException(FailureCode.validationFailed);
        }
        if (amount > (order.toEntity().balance * 100).round()) {
          throw const DataSourceException(FailureCode.paymentExceedsDue);
        }
        if (draft.method.requiresReference && draft.reference == null) {
          throw const DataSourceException(FailureCode.paymentReferenceRequired);
        }
        if (draft.fromCashSessionId != null) {
          if (!draft.method.isCash) {
            throw const DataSourceException(FailureCode.validationFailed);
          }
          final CashRegisterRepository? cash = _cash;
          if (cash == null) {
            throw const DataSourceException(FailureCode.cashSessionNotOpen);
          }
          final Result<CashMovement> moved = await cash.recordMovement(
            CashMovementDraft(
              type: CashMovementType.cashOut,
              amount: draft.amount,
              reason: CashMovementReason.supplierPayment,
              description:
                  'Pago ${order.displayNumber} · ${order.supplier.name}',
            ),
          );
          if (moved case Failed<CashMovement>(:final Failure failure)) {
            throw DataSourceException(failure.code, detail: failure.detail);
          }
        }
        order
          ..paidAmount = (order.paidAmount * 100 + amount).round() / 100
          ..payments.add(
            PurchasePayment(
              id: 'payment-${++_sequence}',
              paidAt: _clock(),
              amount: draft.amount,
              methodName: draft.method.name,
              isCash: draft.method.isCash,
              fromCash: draft.fromCashSessionId != null,
              reference: draft.reference,
              note: draft.note,
              paidByName: _userName,
            ),
          );
        return order.toEntity();
      });

  @override
  Future<Result<Payables>> getPayables({
    String? supplierId,
  }) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final DateTime now = _clock();
    final DateTime today = DateTime(now.year, now.month, now.day);
    final List<PayableOrder> orders =
        <PayableOrder>[
          for (final _Order order in _orders)
            if (supplierId == null || order.supplier.id == supplierId)
              if (order.toEntity(withDetail: false) case final PurchaseOrder o
                  when o.canPay)
                PayableOrder(
                  order: o,
                  overdue: o.dueDate != null && o.dueDate!.isBefore(today),
                ),
        ]..sort((PayableOrder a, PayableOrder b) {
          final DateTime? da = a.order.dueDate;
          final DateTime? db = b.order.dueDate;
          if (da != db) {
            if (da == null) return 1;
            if (db == null) return -1;
            return da.compareTo(db);
          }
          return a.order.createdAt.compareTo(b.order.createdAt);
        });
    final Map<String, PayableSupplier> bySupplier = <String, PayableSupplier>{};
    int total = 0;
    int overdue = 0;
    for (final PayableOrder payable in orders) {
      final int balance = (payable.order.balance * 100).round();
      total += balance;
      if (payable.overdue) overdue += balance;
      final PayableSupplier? current = bySupplier[payable.order.supplier.id];
      bySupplier[payable.order.supplier.id] = PayableSupplier(
        supplier: payable.order.supplier,
        balance: ((current?.balance ?? 0) * 100 + balance).round() / 100,
        overdue:
            ((current?.overdue ?? 0) * 100 + (payable.overdue ? balance : 0))
                .round() /
            100,
        orderCount: (current?.orderCount ?? 0) + 1,
      );
    }
    return Payables(
      total: total / 100,
      overdue: overdue / 100,
      suppliers: bySupplier.values.toList()
        ..sort(
          (PayableSupplier a, PayableSupplier b) =>
              b.balance.compareTo(a.balance),
        ),
      orders: orders,
    );
  });

  _Order _find(String id) => _orders.firstWhere(
    (_Order order) => order.id == id,
    orElse: () =>
        throw const DataSourceException(FailureCode.purchaseOrderNotFound),
  );

  static void _expect(_Order order, Set<PurchaseStatus> allowed) {
    if (!allowed.contains(order.status)) {
      throw const DataSourceException(FailureCode.invalidPurchaseTransition);
    }
  }

  /// The destination; empty means the active branch.
  BranchRef _branch(String id) => id.isEmpty
      ? _active
      : (_session.activeMembership?.branches ?? <BranchRef>[_active])
                .where((BranchRef branch) => branch.id == id)
                .firstOrNull ??
            (id == _active.id
                ? _active
                : throw const DataSourceException(FailureCode.branchNotFound));

  Future<PurchaseSupplierRef> _usableSupplier(String? id) async {
    if (id == null) {
      throw const DataSourceException(FailureCode.purchaseSupplierRequired);
    }
    final Result<Supplier> found = await _suppliers.getById(id);
    return switch (found) {
      Success<Supplier>(:final Supplier value) when value.isActive =>
        PurchaseSupplierRef(id: value.id, name: value.name, phone: value.phone),
      Success<Supplier>() => throw const DataSourceException(
        FailureCode.supplierInactive,
      ),
      Failed<Supplier>(:final Failure failure) => throw DataSourceException(
        failure.code,
      ),
    };
  }

  /// What the demo orders of [branchId] say about each product or variant
  /// (by `'productId:variantId'`, empty for a simple product): what is still
  /// to arrive and the last supplier and effective cost, like
  /// `GET /stock/reorder`.
  Map<String, PurchaseHint> purchaseHints(String branchId) {
    final Map<String, PurchaseHint> hints = <String, PurchaseHint>{};
    final List<_Order> placed =
        _orders
            .where(
              (_Order o) =>
                  o.branch.id == branchId &&
                  o.status != PurchaseStatus.draft &&
                  o.status != PurchaseStatus.cancelled,
            )
            .toList()
          ..sort(
            (_Order a, _Order b) => (a.confirmedAt ?? a.createdAt).compareTo(
              b.confirmedAt ?? b.createdAt,
            ),
          );
    for (final _Order order in placed) {
      final bool open =
          order.status == PurchaseStatus.confirmed ||
          order.status == PurchaseStatus.partiallyReceived;
      final List<PurchaseOrderLine> lines = order.toEntity().lines;
      for (final PurchaseOrderLine line in lines) {
        final String key = '${line.productId}:${line.variantId ?? ''}';
        final int pending = open
            ? (line.quantityOrdered - line.quantityReceived).clamp(0, 1 << 30)
            : 0;
        hints[key] = (
          incoming: (hints[key]?.incoming ?? 0) + pending,
          supplier: order.supplier,
          unitCost: line.effectiveUnitCost,
          purchasedAt: order.confirmedAt ?? order.createdAt,
        );
      }
    }
    return hints;
  }

  /// A partially received order from Distribuidora Andina (with an advance,
  /// its payment date passed), a confirmed one from Importadora Illimani and
  /// a draft.
  static List<_Order> _seed(DateTime now) {
    final Map<String, Product> products = <String, Product>{
      for (final Product product in CatalogSeedData.products())
        product.id: product,
    };
    _Line line(
      String id,
      String productId,
      int quantity,
      double cost, {
      String? variantId,
      int received = 0,
    }) {
      final Product product = products[productId]!;
      final ProductVariant? variant = variantId == null
          ? null
          : product.variantById(variantId);
      return _Line(
        id: id,
        productId: productId,
        variantId: variant?.id,
        productName: product.name,
        variantLabel: variant?.label,
        quantity: quantity,
        unitCost: cost,
      )..received = received;
    }

    const BranchRef sopocachi = BranchRef(
      id: 'branch-1',
      name: 'Sopocachi',
      code: 'C1',
    );
    final DateTime lastWeek = now.subtract(const Duration(days: 6));
    final DateTime yesterday = now.subtract(const Duration(days: 1));
    final DateTime today = DateTime(now.year, now.month, now.day);
    return <_Order>[
      _Order(
          id: 'purchase-seed-1',
          number: 1,
          supplier: const PurchaseSupplierRef(
            id: 'supplier-1',
            name: 'Distribuidora Andina',
            phone: '71234500',
          ),
          branch: sopocachi,
          createdByName: 'Demo',
          createdAt: lastWeek,
        )
        ..status = PurchaseStatus.partiallyReceived
        ..confirmedAt = lastWeek
        ..dueDate = today.subtract(const Duration(days: 1))
        ..paidAmount = 200
        ..payments.add(
          PurchasePayment(
            id: 'payment-seed-1',
            paidAt: lastWeek,
            amount: 200,
            methodName: 'QR',
            reference: 'QR-20431',
            paidByName: 'Demo',
          ),
        )
        ..lines.addAll(<_Line>[
          line(
            'purchase-seed-1-line-1',
            'p-011',
            12,
            38,
            variantId: 'negra/m',
            received: 6,
          ),
          line('purchase-seed-1-line-2', 'p-008', 10, 28, received: 10),
        ])
        ..receipts.add(
          PurchaseReceipt(
            id: 'receipt-seed-1',
            receivedAt: lastWeek.add(const Duration(days: 2)),
            receivedByName: 'Demo',
            lines: const <String, int>{
              'purchase-seed-1-line-1': 6,
              'purchase-seed-1-line-2': 10,
            },
          ),
        ),
      _Order(
          id: 'purchase-seed-2',
          number: 2,
          supplier: const PurchaseSupplierRef(
            id: 'supplier-2',
            name: 'Importadora Illimani',
            phone: '76598011',
          ),
          branch: sopocachi,
          createdByName: 'Demo',
          createdAt: yesterday,
        )
        ..status = PurchaseStatus.confirmed
        ..confirmedAt = yesterday
        ..expectedDate = today.add(const Duration(days: 2))
        ..dueDate = today.add(const Duration(days: 30))
        ..discountAmount = 20
        ..lines.addAll(<_Line>[
          line('purchase-seed-2-line-1', 'p-006', 6, 55),
          line('purchase-seed-2-line-2', 'p-014', 5, 48),
        ]),
      _Order(
          id: 'purchase-seed-3',
          number: 3,
          supplier: const PurchaseSupplierRef(
            id: 'supplier-1',
            name: 'Distribuidora Andina',
            phone: '71234500',
          ),
          branch: sopocachi,
          createdByName: 'Demo',
          createdAt: now.subtract(const Duration(hours: 2)),
        )
        ..note = 'Pedir antes del viernes'
        ..lines.add(line('purchase-seed-3-line-1', 'p-004', 8, 95)),
    ];
  }
}

final class _Line {
  _Line({
    required this.id,
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.unitCost,
    this.variantId,
    this.variantLabel,
    this.discountAmount = 0,
  });

  final String id;
  final String productId;
  final String? variantId;
  final String productName;
  final String? variantLabel;
  final int quantity;
  final double unitCost;
  final double discountAmount;
  int received = 0;

  PurchaseDraftLine get draft => PurchaseDraftLine(
    productId: productId,
    variantId: variantId,
    productName: productName,
    variantLabel: variantLabel,
    quantity: quantity,
    unitCost: unitCost,
    discountAmount: discountAmount,
  );
}

/// A demo order as it is stored; [toEntity] computes its amounts.
final class _Order {
  _Order({
    required this.id,
    required this.number,
    required this.supplier,
    required this.branch,
    required this.createdByName,
    required this.createdAt,
  });

  factory _Order.copyOf(_Order other) =>
      _Order(
          id: other.id,
          number: other.number,
          supplier: other.supplier,
          branch: other.branch,
          createdByName: other.createdByName,
          createdAt: other.createdAt,
        )
        ..status = other.status
        ..closedWithPending = other.closedWithPending
        ..discountAmount = other.discountAmount
        ..taxAmount = other.taxAmount
        ..paidAmount = other.paidAmount
        ..lines.addAll(other.lines);

  final String id;
  final int number;
  PurchaseSupplierRef supplier;
  BranchRef branch;
  final String createdByName;
  final DateTime createdAt;
  PurchaseStatus status = PurchaseStatus.draft;
  bool closedWithPending = false;
  DateTime? expectedDate;
  DateTime? dueDate;
  double discountAmount = 0;
  double taxAmount = 0;
  double paidAmount = 0;
  String? note;
  String? cancelReason;
  DateTime? confirmedAt;
  DateTime? cancelledAt;
  final List<_Line> lines = <_Line>[];
  final List<PurchaseReceipt> receipts = <PurchaseReceipt>[];
  final List<PurchasePayment> payments = <PurchasePayment>[];

  String get displayNumber => 'OC-${number.toString().padLeft(4, '0')}';

  /// Replaces the fields and lines with [draft]'s.
  void _apply(PurchaseOrderDraft draft) {
    expectedDate = draft.expectedDate;
    dueDate = draft.dueDate;
    discountAmount = draft.discountAmount;
    taxAmount = draft.taxAmount;
    note = draft.note;
    lines
      ..clear()
      ..addAll(<_Line>[
        for (final (int i, PurchaseDraftLine line) in draft.lines.indexed)
          _Line(
            id: '$id-line-${i + 1}',
            productId: line.productId,
            variantId: line.variantId,
            productName: line.productName,
            variantLabel: line.variantLabel,
            quantity: line.quantity,
            unitCost: line.unitCost,
            discountAmount: line.discountAmount,
          ),
      ]);
  }

  PurchaseOrder toEntity({bool withDetail = true}) {
    final PurchaseTotals totals = PurchaseTotals.of(
      PurchaseOrderDraft(
        supplierId: supplier.id,
        branchId: branch.id,
        discountAmount: discountAmount,
        taxAmount: taxAmount,
        lines: <PurchaseDraftLine>[for (final _Line line in lines) line.draft],
      ),
    );
    int receivedCents = 0;
    for (final (int i, _Line line) in lines.indexed) {
      receivedCents += line.received >= line.quantity
          ? totals.allocated[i]
          : (totals.allocated[i] * line.received / line.quantity).round();
    }
    final int dueCents = switch (status) {
      PurchaseStatus.cancelled => 0,
      _ when closedWithPending => receivedCents,
      _ => totals.total,
    };
    final int paidCents = (paidAmount * 100).round();
    return PurchaseOrder(
      id: id,
      number: number,
      displayNumber: displayNumber,
      status: status,
      paymentStatus: paidCents <= 0
          ? PurchasePaymentStatus.unpaid
          : paidCents >= dueCents
          ? PurchasePaymentStatus.paid
          : PurchasePaymentStatus.partial,
      closedWithPending: closedWithPending,
      supplier: supplier,
      branchId: branch.id,
      branchName: branch.name,
      expectedDate: expectedDate,
      dueDate: dueDate,
      subtotal: totals.subtotalAmount,
      discountAmount: discountAmount,
      taxAmount: taxAmount,
      total: totals.totalAmount,
      receivedAmount: receivedCents / 100,
      paidAmount: paidAmount,
      amountDue: dueCents / 100,
      balance: (dueCents - paidCents).clamp(0, dueCents) / 100,
      lineCount: lines.length,
      unitsOrdered: lines.fold(0, (int sum, _Line l) => sum + l.quantity),
      unitsReceived: lines.fold(0, (int sum, _Line l) => sum + l.received),
      note: withDetail ? note : null,
      cancelReason: withDetail ? cancelReason : null,
      createdByName: withDetail ? createdByName : null,
      createdAt: createdAt,
      confirmedAt: withDetail ? confirmedAt : null,
      cancelledAt: withDetail ? cancelledAt : null,
      lines: !withDetail
          ? const <PurchaseOrderLine>[]
          : <PurchaseOrderLine>[
              for (final (int i, _Line line) in lines.indexed)
                PurchaseOrderLine(
                  id: line.id,
                  productId: line.productId,
                  variantId: line.variantId,
                  productName: line.productName,
                  variantLabel: line.variantLabel,
                  quantityOrdered: line.quantity,
                  quantityReceived: line.received,
                  unitCost: line.unitCost,
                  discountAmount: line.discountAmount,
                  lineTotal: totals.lineTotals[i] / 100,
                  effectiveUnitCost: totals.effectiveUnitCost(i, line.quantity),
                ),
            ],
      receipts: withDetail
          ? List<PurchaseReceipt>.unmodifiable(receipts)
          : const <PurchaseReceipt>[],
      payments: withDetail
          ? List<PurchasePayment>.unmodifiable(payments)
          : const <PurchasePayment>[],
    );
  }
}

/// [PurchaseOrderRepository] against `/v1/purchase-orders`.
final class RemotePurchaseOrderRepository implements PurchaseOrderRepository {
  RemotePurchaseOrderRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  @override
  Future<Result<PurchaseOrderPage>> getOrders({
    Set<PurchaseStatus> statuses = const <PurchaseStatus>{},
    String? cursor,
  }) => guardApi(() async {
    final Json data = await _client.get(
      '/purchase-orders',
      query: <String, Object?>{
        if (statuses.isNotEmpty)
          'status': statuses.map((PurchaseStatus s) => s.name).join(','),
        'cursor': ?cursor,
      },
    ) as Json;
    return PurchaseOrderPage(
      items: <PurchaseOrder>[
        for (final Json item in data.list('items')) order(item),
      ],
      nextCursor: data.strOrNull('nextCursor'),
    );
  });

  @override
  Future<Result<PurchaseOrder>> getOrder(String id) => guardApi(
    () async => order(await _client.get('/purchase-orders/$id') as Json),
  );

  @override
  Future<Result<PurchaseOrder>> create(PurchaseOrderDraft draft) =>
      guardApi(() async {
        final String id = ApiClient.newId();
        final Json data = await _client.post(
          '/purchase-orders',
          body: <String, Object?>{'id': id, ..._body(draft)},
          idempotencyKey: id,
        ) as Json;
        return order(data);
      });

  @override
  Future<Result<PurchaseOrder>> update(String id, PurchaseOrderDraft draft) =>
      guardApi(() async {
        final Json data = await _client.put(
          '/purchase-orders/$id',
          body: _body(draft),
        ) as Json;
        return order(data);
      });

  @override
  Future<Result<PurchaseOrder>> confirm(String id) => guardApi(() async {
    final Json data = await _client.post(
      '/purchase-orders/$id/confirm',
      idempotencyKey: ApiClient.newId(),
    ) as Json;
    return order(data);
  });

  @override
  Future<Result<PurchaseOrder>> receive(
    String id,
    Map<String, int> quantities, {
    String? note,
  }) => guardApi(() async {
    final String receiptId = ApiClient.newId();
    final Json data = await _client.post(
      '/purchase-orders/$id/receipts',
      body: <String, Object?>{
        'id': receiptId,
        'lines': <Json>[
          for (final MapEntry<String, int> entry in quantities.entries)
            <String, Object?>{
              'orderLineId': entry.key,
              'quantity': entry.value,
            },
        ],
        'note': ?note,
      },
      idempotencyKey: receiptId,
    ) as Json;
    return order(data);
  });

  @override
  Future<Result<PurchaseOrder>> cancel(String id, {String? reason}) =>
      guardApi(() async {
        final Json data = await _client.post(
          '/purchase-orders/$id/cancel',
          body: <String, Object?>{'reason': ?reason},
          idempotencyKey: ApiClient.newId(),
        ) as Json;
        return order(data);
      });

  @override
  Future<Result<PurchaseOrder>> pay(String id, PurchasePaymentDraft draft) =>
      guardApi(() async {
        final String paymentId = ApiClient.newId();
        final Json data = await _client.post(
          '/purchase-orders/$id/payments',
          body: <String, Object?>{
            'id': paymentId,
            'paymentMethodId': draft.method.id,
            'amount': draft.amount,
            'reference': ?draft.reference,
            'note': ?draft.note,
            'fromCashSessionId': ?draft.fromCashSessionId,
          },
          idempotencyKey: paymentId,
        ) as Json;
        return order(data);
      });

  @override
  Future<Result<Payables>> getPayables({String? supplierId}) =>
      guardApi(() async {
        final Json data = await _client.get(
          '/payables',
          query: <String, Object?>{'supplierId': ?supplierId},
        ) as Json;
        return Payables(
          total: data.number('total'),
          overdue: data.numberOrNull('overdue') ?? 0,
          suppliers: <PayableSupplier>[
            for (final Json item in data.list('suppliers'))
              PayableSupplier(
                supplier: _supplier(item.obj('supplier')),
                balance: item.number('balance'),
                overdue: item.numberOrNull('overdue') ?? 0,
                orderCount: item.integerOrNull('orderCount') ?? 0,
              ),
          ],
          orders: <PayableOrder>[
            for (final Json item in data.list('orders'))
              PayableOrder(order: order(item), overdue: item.flag('overdue')),
          ],
        );
      });

  static PurchaseSupplierRef _supplier(Json json) {
    final String? phone = json.strOrNull('phone');
    return PurchaseSupplierRef(
      id: json.str('id'),
      name: json.str('name'),
      phone: phone == null ? null : BolivianPhoneNumber.normalize(phone),
    );
  }

  static Json _body(PurchaseOrderDraft draft) => <String, Object?>{
    'supplierId': draft.supplierId,
    'branchId': draft.branchId,
    'expectedDate': _day(draft.expectedDate),
    'dueDate': _day(draft.dueDate),
    'discountAmount': draft.discountAmount,
    'taxAmount': draft.taxAmount,
    'note': ?draft.note,
    'lines': <Json>[
      for (final PurchaseDraftLine line in draft.lines)
        <String, Object?>{
          'productId': line.productId,
          'variantId': ?line.variantId,
          'quantity': line.quantity,
          'unitCost': line.unitCost,
          if (line.discountAmount > 0) 'discountAmount': line.discountAmount,
        },
    ],
  };

  /// `YYYY-MM-DD`, the backend's `date` columns.
  static String? _day(DateTime? date) => date == null
      ? null
      : '${date.year.toString().padLeft(4, '0')}-'
            '${date.month.toString().padLeft(2, '0')}-'
            '${date.day.toString().padLeft(2, '0')}';

  /// A calendar date, without moving it to another time zone.
  static DateTime? _dateOnly(Json json, String key) {
    final String? value = json.strOrNull(key);
    if (value == null) return null;
    final DateTime parsed = DateTime.parse(value);
    return DateTime(parsed.year, parsed.month, parsed.day);
  }

  /// `PurchaseOrderDto` (or its summary) → [PurchaseOrder].
  static PurchaseOrder order(Json json) {
    final Json branch = json.obj('branch');
    return PurchaseOrder(
      id: json.str('id'),
      number: json.integer('number'),
      displayNumber: json.str('displayNumber'),
      status: PurchaseStatus.values.byName(json.str('status')),
      paymentStatus: PurchasePaymentStatus.values.byName(
        json.strOrNull('paymentStatus') ?? 'unpaid',
      ),
      closedWithPending: json.flag('closedWithPending'),
      supplier: _supplier(json.obj('supplier')),
      branchId: branch.str('id'),
      branchName: branch.str('name'),
      expectedDate: _dateOnly(json, 'expectedDate'),
      dueDate: _dateOnly(json, 'dueDate'),
      subtotal: json.numberOrNull('subtotal') ?? 0,
      discountAmount: json.numberOrNull('discountAmount') ?? 0,
      taxAmount: json.numberOrNull('taxAmount') ?? 0,
      total: json.number('total'),
      receivedAmount: json.numberOrNull('receivedAmount') ?? 0,
      paidAmount: json.numberOrNull('paidAmount') ?? 0,
      amountDue: json.numberOrNull('amountDue'),
      balance: json.numberOrNull('balance'),
      lineCount: json.integerOrNull('lineCount') ?? 0,
      unitsOrdered: json.integerOrNull('unitsOrdered') ?? 0,
      unitsReceived: json.integerOrNull('unitsReceived') ?? 0,
      note: json.strOrNull('note'),
      cancelReason: json.strOrNull('cancelReason'),
      createdByName: json.objOrNull('createdBy')?.strOrNull('name'),
      createdAt: json.date('createdAt'),
      confirmedAt: json.dateOrNull('confirmedAt'),
      cancelledAt: json.dateOrNull('cancelledAt'),
      lines: <PurchaseOrderLine>[
        if (json['lines'] != null)
          for (final Json line in json.list('lines'))
            PurchaseOrderLine(
              id: line.str('id'),
              productId: line.str('productId'),
              variantId: line.strOrNull('variantId'),
              productName: line.str('productName'),
              variantLabel: line.strOrNull('variantLabel'),
              quantityOrdered: line.integer('quantityOrdered'),
              quantityReceived: line.integer('quantityReceived'),
              unitCost: line.number('unitCost'),
              discountAmount: line.numberOrNull('discountAmount') ?? 0,
              lineTotal: line.number('lineTotal'),
              effectiveUnitCost: line.number('effectiveUnitCost'),
            ),
      ],
      receipts: <PurchaseReceipt>[
        if (json['receipts'] != null)
          for (final Json receipt in json.list('receipts'))
            PurchaseReceipt(
              id: receipt.str('id'),
              receivedAt: receipt.date('receivedAt'),
              receivedByName:
                  receipt.objOrNull('receivedBy')?.strOrNull('name') ?? '',
              note: receipt.strOrNull('note'),
              lines: <String, int>{
                for (final Json line in receipt.list('lines'))
                  line.str('orderLineId'): line.integer('quantity'),
              },
            ),
      ],
      payments: <PurchasePayment>[
        if (json['payments'] != null)
          for (final Json payment in json.list('payments'))
            PurchasePayment(
              id: payment.str('id'),
              paidAt: payment.date('paidAt'),
              amount: payment.number('amount'),
              methodName: payment.obj('method').str('name'),
              isCash: payment.obj('method').flag('isCash'),
              fromCash: payment.flag('fromCash'),
              reference: payment.strOrNull('reference'),
              note: payment.strOrNull('note'),
              paidByName: payment.objOrNull('paidBy')?.strOrNull('name') ?? '',
            ),
      ],
    );
  }
}
