import 'package:equatable/equatable.dart';

import '../../../../core/domain/payment_method.dart';
import 'sale.dart';

/// Filters of the sales history. Every field is optional; together they
/// narrow the list.
final class SaleQuery extends Equatable {
  const SaleQuery({this.from, this.to, this.paymentMethod, this.number});

  /// Sales at or after this moment.
  final DateTime? from;

  /// Sales before this moment (exclusive), so a day is `[00:00, next 00:00)`.
  final DateTime? to;

  /// Sales paid (at least partly) with this method.
  final PaymentMethod? paymentMethod;

  /// Exact sale number (`#0141` is 141); dates still apply when set.
  final int? number;

  bool matches(Sale sale) {
    final DateTime? from = this.from;
    final DateTime? to = this.to;
    final PaymentMethod? method = paymentMethod;
    return (from == null || !sale.createdAt.isBefore(from)) &&
        (to == null || sale.createdAt.isBefore(to)) &&
        (method == null || sale.paidWith(method)) &&
        (number == null || sale.number == number);
  }

  @override
  List<Object?> get props => <Object?>[from, to, paymentMethod, number];
}

/// A page of the sales history; [nextCursor] continues it.
final class SalePage {
  const SalePage({required this.items, this.nextCursor});

  final List<Sale> items;

  /// `null` on the last page.
  final String? nextCursor;

  bool get hasMore => nextCursor != null;
}
