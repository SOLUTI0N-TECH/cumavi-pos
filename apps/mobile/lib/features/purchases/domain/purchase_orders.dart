import 'package:equatable/equatable.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';

/// draft → confirmed → partiallyReceived → received, or cancelled
/// (compras.md §5).
enum PurchaseStatus { draft, confirmed, partiallyReceived, received, cancelled }

/// Independent of [PurchaseStatus]: unpaid → partial → paid.
enum PurchasePaymentStatus { unpaid, partial, paid }

/// The chips of "Órdenes".
enum PurchaseListFilter {
  all(<PurchaseStatus>{}),
  drafts(<PurchaseStatus>{PurchaseStatus.draft}),
  pending(<PurchaseStatus>{
    PurchaseStatus.confirmed,
    PurchaseStatus.partiallyReceived,
  }),
  received(<PurchaseStatus>{PurchaseStatus.received}),
  cancelled(<PurchaseStatus>{PurchaseStatus.cancelled});

  const PurchaseListFilter(this.statuses);

  /// Empty: every status.
  final Set<PurchaseStatus> statuses;
}

/// Who the order is for, as the order shows it.
final class PurchaseSupplierRef extends Equatable {
  const PurchaseSupplierRef({required this.id, required this.name, this.phone});

  final String id;
  final String name;

  /// National number, for WhatsApp.
  final String? phone;

  @override
  List<Object?> get props => <Object?>[id, name, phone];
}

final class PurchaseOrderLine extends Equatable {
  const PurchaseOrderLine({
    required this.id,
    required this.productId,
    required this.productName,
    required this.quantityOrdered,
    required this.unitCost,
    required this.lineTotal,
    required this.effectiveUnitCost,
    this.variantId,
    this.variantLabel,
    this.quantityReceived = 0,
    this.discountAmount = 0,
  });

  final String id;
  final String productId;
  final String? variantId;
  final String productName;
  final String? variantLabel;
  final int quantityOrdered;
  final int quantityReceived;
  final double unitCost;
  final double discountAmount;

  /// quantity × cost − line discount.
  final double lineTotal;

  /// What each unit costs once the order's discount and tax are spread.
  final double effectiveUnitCost;

  int get quantityPending => quantityOrdered - quantityReceived;

  /// "Polera básica · M / Rojo".
  String get displayName => variantLabel == null || variantLabel!.isEmpty
      ? productName
      : '$productName · $variantLabel';

  @override
  List<Object?> get props => <Object?>[
    id,
    productId,
    variantId,
    productName,
    variantLabel,
    quantityOrdered,
    quantityReceived,
    unitCost,
    discountAmount,
    lineTotal,
    effectiveUnitCost,
  ];
}

/// One delivery of the supplier.
final class PurchaseReceipt extends Equatable {
  const PurchaseReceipt({
    required this.id,
    required this.receivedAt,
    required this.receivedByName,
    required this.lines,
    this.note,
  });

  final String id;
  final DateTime receivedAt;
  final String receivedByName;
  final String? note;

  /// Units of each order line that came in this delivery.
  final Map<String, int> lines;

  int get units => lines.values.fold(0, (int sum, int q) => sum + q);

  @override
  List<Object?> get props => <Object?>[
    id,
    receivedAt,
    receivedByName,
    note,
    lines,
  ];
}

/// A purchase order. In lists only the header comes ([lines] empty), with
/// [lineCount] and the units.
final class PurchaseOrder extends Equatable {
  const PurchaseOrder({
    required this.id,
    required this.number,
    required this.displayNumber,
    required this.status,
    required this.supplier,
    required this.branchId,
    required this.branchName,
    required this.total,
    required this.createdAt,
    this.paymentStatus = PurchasePaymentStatus.unpaid,
    this.closedWithPending = false,
    this.expectedDate,
    this.dueDate,
    this.subtotal = 0,
    this.discountAmount = 0,
    this.taxAmount = 0,
    this.receivedAmount = 0,
    this.paidAmount = 0,
    double? amountDue,
    double? balance,
    this.lineCount = 0,
    this.unitsOrdered = 0,
    this.unitsReceived = 0,
    this.note,
    this.cancelReason,
    this.createdByName,
    this.confirmedAt,
    this.cancelledAt,
    this.lines = const <PurchaseOrderLine>[],
    this.receipts = const <PurchaseReceipt>[],
  }) : amountDue = amountDue ?? total,
       balance = balance ?? total;

  final String id;
  final int number;

  /// `OC-0001`.
  final String displayNumber;
  final PurchaseStatus status;
  final PurchasePaymentStatus paymentStatus;

  /// Cancelled with deliveries: what was pending got closed (COM-R6).
  final bool closedWithPending;
  final PurchaseSupplierRef supplier;

  /// Where the goods go.
  final String branchId;
  final String branchName;
  final DateTime? expectedDate;

  /// When it has to be paid.
  final DateTime? dueDate;
  final double subtotal;
  final double discountAmount;
  final double taxAmount;
  final double total;
  final double receivedAmount;
  final double paidAmount;

  /// What is owed to the supplier: the total, what arrived if closed with
  /// pending units, nothing if cancelled.
  final double amountDue;

  /// [amountDue] − [paidAmount].
  final double balance;
  final int lineCount;
  final int unitsOrdered;
  final int unitsReceived;
  final String? note;
  final String? cancelReason;
  final String? createdByName;
  final DateTime createdAt;
  final DateTime? confirmedAt;
  final DateTime? cancelledAt;
  final List<PurchaseOrderLine> lines;
  final List<PurchaseReceipt> receipts;

  bool get isDraft => status == PurchaseStatus.draft;

  /// Goods can still arrive.
  bool get canReceive =>
      status == PurchaseStatus.confirmed ||
      status == PurchaseStatus.partiallyReceived;

  /// "Cancelar" (or "Cerrar con pendientes" once something arrived).
  bool get canCancel =>
      status == PurchaseStatus.draft ||
      status == PurchaseStatus.confirmed ||
      status == PurchaseStatus.partiallyReceived;

  /// The form's fields, to edit a draft.
  PurchaseOrderDraft toDraft() => PurchaseOrderDraft(
    supplierId: supplier.id,
    supplierName: supplier.name,
    branchId: branchId,
    expectedDate: expectedDate,
    dueDate: dueDate,
    discountAmount: discountAmount,
    taxAmount: taxAmount,
    note: note,
    lines: <PurchaseDraftLine>[
      for (final PurchaseOrderLine line in lines)
        PurchaseDraftLine(
          productId: line.productId,
          variantId: line.variantId,
          productName: line.productName,
          variantLabel: line.variantLabel,
          quantity: line.quantityOrdered,
          unitCost: line.unitCost,
          discountAmount: line.discountAmount,
        ),
    ],
  );

  @override
  List<Object?> get props => <Object?>[
    id,
    number,
    displayNumber,
    status,
    paymentStatus,
    closedWithPending,
    supplier,
    branchId,
    branchName,
    expectedDate,
    dueDate,
    subtotal,
    discountAmount,
    taxAmount,
    total,
    receivedAmount,
    paidAmount,
    amountDue,
    balance,
    lineCount,
    unitsOrdered,
    unitsReceived,
    note,
    cancelReason,
    createdByName,
    createdAt,
    confirmedAt,
    cancelledAt,
    lines,
    receipts,
  ];
}

final class PurchaseDraftLine extends Equatable {
  const PurchaseDraftLine({
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.unitCost,
    this.variantId,
    this.variantLabel,
    this.discountAmount = 0,
  });

  final String productId;
  final String? variantId;
  final String productName;
  final String? variantLabel;
  final int quantity;
  final double unitCost;
  final double discountAmount;

  String get displayName => variantLabel == null || variantLabel!.isEmpty
      ? productName
      : '$productName · $variantLabel';

  PurchaseDraftLine copyWith({
    int? quantity,
    double? unitCost,
    double? discountAmount,
  }) => PurchaseDraftLine(
    productId: productId,
    variantId: variantId,
    productName: productName,
    variantLabel: variantLabel,
    quantity: quantity ?? this.quantity,
    unitCost: unitCost ?? this.unitCost,
    discountAmount: discountAmount ?? this.discountAmount,
  );

  @override
  List<Object?> get props => <Object?>[
    productId,
    variantId,
    productName,
    variantLabel,
    quantity,
    unitCost,
    discountAmount,
  ];
}

/// The fields of "Nueva orden de compra".
final class PurchaseOrderDraft extends Equatable {
  const PurchaseOrderDraft({
    required this.supplierId,
    required this.branchId,
    required this.lines,
    this.supplierName,
    this.expectedDate,
    this.dueDate,
    this.discountAmount = 0,
    this.taxAmount = 0,
    this.note,
  });

  final String? supplierId;
  final String? supplierName;
  final String branchId;
  final DateTime? expectedDate;
  final DateTime? dueDate;
  final double discountAmount;
  final double taxAmount;
  final String? note;
  final List<PurchaseDraftLine> lines;

  @override
  List<Object?> get props => <Object?>[
    supplierId,
    supplierName,
    branchId,
    expectedDate,
    dueDate,
    discountAmount,
    taxAmount,
    note,
    lines,
  ];
}

/// The totals of a draft, in cents like the backend (COM-R2): the order's
/// discount and tax are spread over the lines by largest remainder.
final class PurchaseTotals {
  const PurchaseTotals._({
    required this.lineTotals,
    required this.allocated,
    required this.subtotal,
    required this.total,
  });

  factory PurchaseTotals.of(PurchaseOrderDraft draft) {
    final List<int> lineCents = <int>[
      for (final PurchaseDraftLine line in draft.lines)
        line.quantity * _cents(line.unitCost) - _cents(line.discountAmount),
    ];
    final int subtotal = lineCents.fold(0, (int a, int b) => a + b);
    final int discount = _cents(draft.discountAmount);
    final int tax = _cents(draft.taxAmount);
    final List<int> discounts = prorate(discount, lineCents);
    final List<int> taxes = prorate(tax, lineCents);
    return PurchaseTotals._(
      lineTotals: lineCents,
      allocated: <int>[
        for (int i = 0; i < lineCents.length; i++)
          lineCents[i] - discounts[i] + taxes[i],
      ],
      subtotal: subtotal,
      total: subtotal - discount + tax,
    );
  }

  /// In cents, per line.
  final List<int> lineTotals;
  final List<int> allocated;
  final int subtotal;
  final int total;

  double get subtotalAmount => subtotal / 100;
  double get totalAmount => total / 100;

  /// Effective unit cost of line [index], in bolivianos.
  double effectiveUnitCost(int index, int quantity) =>
      (allocated[index] / quantity).round() / 100;

  static int _cents(double value) => (value * 100).round();

  /// Splits [total] by [weights] with the largest remainder method; ties go
  /// to the lower index, like the backend.
  static List<int> prorate(int total, List<int> weights) {
    final int sum = weights.fold(0, (int a, int b) => a + b);
    if (sum <= 0 || total <= 0) {
      return List<int>.filled(weights.length, 0);
    }
    final List<double> exact = <double>[
      for (final int w in weights) total * w / sum,
    ];
    final List<int> parts = <int>[for (final double e in exact) e.floor()];
    int remaining = total - parts.fold(0, (int a, int b) => a + b);
    final List<int> order = List<int>.generate(weights.length, (int i) => i)
      ..sort((int a, int b) {
        final double ra = exact[a] - exact[a].floor();
        final double rb = exact[b] - exact[b].floor();
        return rb.compareTo(ra) != 0 ? rb.compareTo(ra) : a.compareTo(b);
      });
    for (final int index in order) {
      if (remaining == 0) break;
      parts[index]++;
      remaining--;
    }
    return parts;
  }
}

/// A page of orders, newest first.
final class PurchaseOrderPage extends Equatable {
  const PurchaseOrderPage({required this.items, this.nextCursor});

  final List<PurchaseOrder> items;
  final String? nextCursor;

  @override
  List<Object?> get props => <Object?>[items, nextCursor];
}

/// The purchase orders of the business: in memory for the demo, the
/// backend's `/v1/purchase-orders` otherwise.
abstract interface class PurchaseOrderRepository {
  /// Newest first; [statuses] empty means all.
  Future<Result<PurchaseOrderPage>> getOrders({
    Set<PurchaseStatus> statuses = const <PurchaseStatus>{},
    String? cursor,
  });

  Future<Result<PurchaseOrder>> getOrder(String id);

  Future<Result<PurchaseOrder>> create(PurchaseOrderDraft draft);

  /// Only drafts (`invalidPurchaseTransition`).
  Future<Result<PurchaseOrder>> update(String id, PurchaseOrderDraft draft);

  Future<Result<PurchaseOrder>> confirm(String id);

  /// [quantities] by order line; enters the stock of the destination branch.
  Future<Result<PurchaseOrder>> receive(
    String id,
    Map<String, int> quantities, {
    String? note,
  });

  /// Cancels it, or closes what is pending if something arrived.
  Future<Result<PurchaseOrder>> cancel(String id, {String? reason});
}

final class GetPurchaseOrders
    implements
        UseCase<
          PurchaseOrderPage,
          ({PurchaseListFilter filter, String? cursor})
        > {
  const GetPurchaseOrders(this._repository);

  final PurchaseOrderRepository _repository;

  @override
  Future<Result<PurchaseOrderPage>> call(
    ({PurchaseListFilter filter, String? cursor}) input,
  ) => _repository.getOrders(
    statuses: input.filter.statuses,
    cursor: input.cursor,
  );
}

final class GetPurchaseOrder implements UseCase<PurchaseOrder, String> {
  const GetPurchaseOrder(this._repository);

  final PurchaseOrderRepository _repository;

  @override
  Future<Result<PurchaseOrder>> call(String input) =>
      _repository.getOrder(input);
}

/// A new order (no [id]) or changes to a draft; [confirm] confirms it too.
typedef PurchaseOrderSave = ({
  String? id,
  PurchaseOrderDraft draft,
  bool confirm,
});

/// "Guardar" / "Guardar y confirmar" with the backend's rules: a supplier,
/// at least one product, units above 0, costs and discounts in range.
final class SavePurchaseOrder
    implements UseCase<PurchaseOrder, PurchaseOrderSave> {
  const SavePurchaseOrder(this._repository);

  final PurchaseOrderRepository _repository;

  @override
  Future<Result<PurchaseOrder>> call(PurchaseOrderSave input) async {
    final PurchaseOrderDraft draft = input.draft;
    final FailureCode? invalid = validate(draft);
    if (invalid != null) {
      return Failed<PurchaseOrder>(ValidationFailure(invalid));
    }
    final String? note = draft.note?.trim();
    final PurchaseOrderDraft clean = PurchaseOrderDraft(
      supplierId: draft.supplierId,
      supplierName: draft.supplierName,
      branchId: draft.branchId,
      expectedDate: draft.expectedDate,
      dueDate: draft.dueDate,
      discountAmount: draft.discountAmount,
      taxAmount: draft.taxAmount,
      note: note == null || note.isEmpty ? null : note,
      lines: draft.lines,
    );
    final Result<PurchaseOrder> saved = switch (input.id) {
      final String id => await _repository.update(id, clean),
      null => await _repository.create(clean),
    };
    if (!input.confirm) return saved;
    return switch (saved) {
      Success<PurchaseOrder>(:final PurchaseOrder value) => _repository.confirm(
        value.id,
      ),
      Failed<PurchaseOrder>() => saved,
    };
  }

  /// The first rule [draft] breaks, or `null`.
  static FailureCode? validate(PurchaseOrderDraft draft) {
    if (draft.supplierId == null) return FailureCode.purchaseSupplierRequired;
    if (draft.lines.isEmpty) return FailureCode.emptyGoodsReceipt;
    for (final PurchaseDraftLine line in draft.lines) {
      if (line.quantity <= 0) return FailureCode.invalidStockQuantity;
      if (line.unitCost < 0) return FailureCode.negativeCostPrice;
      if (line.discountAmount < 0 ||
          line.discountAmount > line.quantity * line.unitCost + 0.001) {
        return FailureCode.invalidDiscount;
      }
    }
    final PurchaseTotals totals = PurchaseTotals.of(draft);
    if (draft.discountAmount < 0 ||
        (draft.discountAmount * 100).round() > totals.subtotal) {
      return FailureCode.invalidDiscount;
    }
    if (draft.taxAmount < 0) return FailureCode.invalidDiscount;
    return null;
  }
}

final class ConfirmPurchaseOrder implements UseCase<PurchaseOrder, String> {
  const ConfirmPurchaseOrder(this._repository);

  final PurchaseOrderRepository _repository;

  @override
  Future<Result<PurchaseOrder>> call(String input) =>
      _repository.confirm(input);
}

typedef PurchaseReceiving = ({
  PurchaseOrder order,
  Map<String, int> quantities,
  String? note,
});

/// "Recibir": at least one unit, and never more than what is pending.
final class ReceivePurchase
    implements UseCase<PurchaseOrder, PurchaseReceiving> {
  const ReceivePurchase(this._repository);

  final PurchaseOrderRepository _repository;

  @override
  Future<Result<PurchaseOrder>> call(PurchaseReceiving input) {
    final Map<String, int> quantities = <String, int>{
      for (final MapEntry<String, int> entry in input.quantities.entries)
        if (entry.value > 0) entry.key: entry.value,
    };
    if (quantities.isEmpty) {
      return Future<Result<PurchaseOrder>>.value(
        const Failed<PurchaseOrder>(
          ValidationFailure(FailureCode.emptyGoodsReceipt),
        ),
      );
    }
    for (final PurchaseOrderLine line in input.order.lines) {
      if ((quantities[line.id] ?? 0) > line.quantityPending) {
        return Future<Result<PurchaseOrder>>.value(
          const Failed<PurchaseOrder>(
            ValidationFailure(FailureCode.receiveQuantityExceeded),
          ),
        );
      }
    }
    final String? note = input.note?.trim();
    return _repository.receive(
      input.order.id,
      quantities,
      note: note == null || note.isEmpty ? null : note,
    );
  }
}

final class CancelPurchaseOrder
    implements UseCase<PurchaseOrder, ({String id, String? reason})> {
  const CancelPurchaseOrder(this._repository);

  final PurchaseOrderRepository _repository;

  @override
  Future<Result<PurchaseOrder>> call(({String id, String? reason}) input) {
    final String? reason = input.reason?.trim();
    return _repository.cancel(
      input.id,
      reason: reason == null || reason.isEmpty ? null : reason,
    );
  }
}
