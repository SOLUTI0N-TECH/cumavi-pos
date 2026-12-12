import 'stock_movement.dart';

/// One product (or variant) of a goods receipt.
final class ReceivingLine {
  const ReceivingLine({
    required this.productId,
    required this.quantity,
    this.variantId,
    this.unitCost,
  });

  final String productId;
  final String? variantId;
  final int quantity;
  final double? unitCost;
}

/// Goods received at once, e.g. from one supplier.
final class GoodsReceipt {
  const GoodsReceipt({
    required this.lines,
    this.supplierId,
    this.supplierName,
    this.note,
  });

  final List<ReceivingLine> lines;

  /// A supplier of the business (Compras); its name is [supplierName].
  final String? supplierId;
  final String? supplierName;

  /// Any remark about the receipt.
  final String? note;

  /// What each movement of the receipt reads in the history: the supplier
  /// and the remark, when there are.
  String? get movementNote {
    final String text = <String>[
      for (final String? part in <String?>[supplierName, note])
        if (part != null && part.trim().isNotEmpty) part.trim(),
    ].join(' · ');
    return text.isEmpty ? null : text;
  }
}

/// How an adjustment reads its quantity.
enum AdjustmentMode {
  /// Units found or returned to the shelf.
  add,

  /// Units taken out (damaged, lost…).
  remove,

  /// The units counted on the shelf; the difference is recorded.
  count,
}

/// "Ajustar stock" of a product or one of its variants.
final class StockAdjustment {
  const StockAdjustment({
    required this.productId,
    required this.mode,
    required this.quantity,
    required this.reason,
    this.variantId,
    this.note,
  });

  final String productId;
  final String? variantId;
  final AdjustmentMode mode;

  /// Units to add or remove, or the counted stock.
  final int quantity;
  final AdjustmentReason? reason;
  final String? note;

  /// Change the adjustment makes on a stock of [current] units.
  int deltaFrom(int current) => switch (mode) {
    AdjustmentMode.add => quantity,
    AdjustmentMode.remove => -quantity,
    AdjustmentMode.count => quantity - current,
  };
}
