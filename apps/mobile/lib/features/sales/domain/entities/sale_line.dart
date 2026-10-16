import 'package:equatable/equatable.dart';

/// Snapshot of a sold product. It copies the name, the variant and the price
/// so a later catalog edit never rewrites history on a printed receipt.
final class SaleLine extends Equatable {
  const SaleLine({
    required this.id,
    required this.productId,
    required this.productName,
    required this.unitPrice,
    required this.quantity,
    this.variantId,
    this.variantLabel,
    this.netTotal,
    this.returnable,
  });

  /// The line's own id (`saleLineId`): returns point at it.
  final String id;
  final String productId;
  final String productName;
  final double unitPrice;
  final int quantity;
  final String? variantId;

  /// `Rojo · 40`, printed under the product name.
  final String? variantLabel;

  /// What the line finally cost after its share of the discount, as the
  /// server prorated it; `null` in the demo, which works it out.
  final double? netTotal;

  /// Units that can still be returned, as the server counts them.
  final int? returnable;

  double get total => unitPrice * quantity;

  @override
  List<Object?> get props => <Object?>[
    id,
    productId,
    productName,
    unitPrice,
    quantity,
    variantId,
    variantLabel,
    netTotal,
    returnable,
  ];
}
