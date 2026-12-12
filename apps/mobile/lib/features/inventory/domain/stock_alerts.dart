import 'package:equatable/equatable.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../../purchases/domain/purchase_orders.dart';

/// A variant (or simple product) at or below its minimum in the active
/// branch, with how much to order (INV-R10).
final class ReorderItem extends Equatable {
  const ReorderItem({
    required this.productId,
    required this.productName,
    required this.quantity,
    required this.minStock,
    required this.suggestedQuantity,
    this.variantId,
    this.variantLabel,
    this.sku,
    this.minFromBusiness = false,
    this.incoming = 0,
    this.lastUnitCost,
    this.lastPurchasedAt,
  });

  final String productId;

  /// `null` for a simple product.
  final String? variantId;
  final String productName;
  final String? variantLabel;
  final String? sku;
  final int quantity;
  final int minStock;

  /// The minimum is the business threshold, not one of its own.
  final bool minFromBusiness;

  /// Still to arrive from confirmed purchase orders of this branch.
  final int incoming;

  /// Up to twice the minimum, minus the stock and what is coming.
  final int suggestedQuantity;

  /// Last effective cost paid; `null` without `product.view_cost` or
  /// when it was never bought.
  final double? lastUnitCost;
  final DateTime? lastPurchasedAt;

  /// Identity in the list: the product, and its variant if it has one.
  String get key => '$productId:${variantId ?? ''}';

  String get displayName => variantLabel == null || variantLabel!.isEmpty
      ? productName
      : '$productName · $variantLabel';

  bool get isOut => quantity <= 0;

  @override
  List<Object?> get props => <Object?>[
    productId,
    variantId,
    productName,
    variantLabel,
    sku,
    quantity,
    minStock,
    minFromBusiness,
    incoming,
    suggestedQuantity,
    lastUnitCost,
    lastPurchasedAt,
  ];
}

/// What to order from one supplier (the last one each product was bought
/// from); `supplier == null` gathers what was never bought.
final class ReorderGroup extends Equatable {
  const ReorderGroup({required this.items, this.supplier});

  final PurchaseSupplierRef? supplier;
  final List<ReorderItem> items;

  /// A purchase order draft for the chosen [quantities] (by
  /// [ReorderItem.key]; 0 or missing leaves the item out), at the last cost
  /// paid.
  PurchaseOrderDraft toPurchaseDraft({
    required String branchId,
    required Map<String, int> quantities,
  }) => PurchaseOrderDraft(
    supplierId: supplier?.id,
    supplierName: supplier?.name,
    branchId: branchId,
    lines: <PurchaseDraftLine>[
      for (final ReorderItem item in items)
        if ((quantities[item.key] ?? 0) > 0)
          PurchaseDraftLine(
            productId: item.productId,
            variantId: item.variantId,
            productName: item.productName,
            variantLabel: item.variantLabel,
            quantity: quantities[item.key]!,
            unitCost: item.lastUnitCost ?? 0,
          ),
    ],
  );

  @override
  List<Object?> get props => <Object?>[supplier, items];
}

/// "Reponer stock" of the active branch.
final class ReorderList extends Equatable {
  const ReorderList({required this.threshold, required this.groups});

  /// The business default minimum.
  final int threshold;
  final List<ReorderGroup> groups;

  int get count => groups.fold(
    0,
    (int total, ReorderGroup group) => total + group.items.length,
  );

  @override
  List<Object?> get props => <Object?>[threshold, groups];
}

/// New minimum of a product (simple) or of one of its variants; `null`
/// goes back to the business threshold.
final class MinStockChange extends Equatable {
  const MinStockChange({
    required this.productId,
    required this.minStock,
    this.variantId,
  });

  final String productId;
  final String? variantId;
  final int? minStock;

  @override
  List<Object?> get props => <Object?>[productId, variantId, minStock];
}

abstract interface class StockAlertsRepository {
  /// What is at or below its minimum in the active branch, by supplier.
  Future<Result<ReorderList>> getReorderList();

  /// Saves the minimums of the active branch.
  Future<Result<void>> setMinStock(List<MinStockChange> changes);
}

final class GetReorderList implements UseCase<ReorderList, NoParams> {
  const GetReorderList(this._repository);

  final StockAlertsRepository _repository;

  @override
  Future<Result<ReorderList>> call(NoParams params) =>
      _repository.getReorderList();
}

/// Whole units from 0; at most 200 at a time, like the server.
final class SetMinStock implements UseCase<void, List<MinStockChange>> {
  const SetMinStock(this._repository);

  final StockAlertsRepository _repository;

  @override
  Future<Result<void>> call(List<MinStockChange> changes) {
    if (changes.isEmpty ||
        changes.length > 200 ||
        changes.any((MinStockChange c) => (c.minStock ?? 0) < 0)) {
      return Future<Result<void>>.value(
        const Failed<void>(ValidationFailure(FailureCode.invalidStockQuantity)),
      );
    }
    return _repository.setMinStock(changes);
  }
}
