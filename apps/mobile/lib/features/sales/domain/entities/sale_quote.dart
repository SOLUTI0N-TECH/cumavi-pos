import 'package:equatable/equatable.dart';

import 'cart_line.dart';

/// A line as the store prices it now, with the stock left.
final class QuotedLine extends Equatable {
  const QuotedLine({
    required this.productId,
    required this.unitPrice,
    this.variantId,
    this.stock,
  });

  final String productId;
  final String? variantId;
  final double unitPrice;
  final int? stock;

  /// The [CartLine.key] it prices.
  String get key => CartLine.keyOf(productId, variantId);

  @override
  List<Object?> get props => <Object?>[productId, variantId, unitPrice, stock];
}

/// What the cart costs now (`POST /sales/quote`); nothing is saved.
final class SaleQuote extends Equatable {
  const SaleQuote({
    required this.subtotal,
    required this.discount,
    required this.total,
    required this.lines,
  });

  final double subtotal;
  final double discount;
  final double total;
  final List<QuotedLine> lines;

  Map<String, double> get prices => <String, double>{
    for (final QuotedLine line in lines) line.key: line.unitPrice,
  };

  /// The current prices of a `priceChanged` (`details.lines[{productId,
  /// variantId, current}]`), by [CartLine.key].
  static Map<String, double> pricesFromDetails(Map<String, Object?>? details) {
    final Object? lines = details?['lines'];
    if (lines is! List<Object?>) return const <String, double>{};
    return <String, double>{
      for (final Object? line in lines)
        if (line is Map<String, Object?> && line['current'] is num)
          CartLine.keyOf(
            line['productId']! as String,
            line['variantId'] as String?,
          ): (line['current']! as num)
              .toDouble(),
    };
  }

  @override
  List<Object?> get props => <Object?>[subtotal, discount, total, lines];
}
