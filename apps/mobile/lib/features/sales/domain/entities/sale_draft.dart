import 'package:equatable/equatable.dart';

import 'cart.dart';
import 'sale_payment.dart';

/// Everything the checkout screen collected to register a sale.
final class SaleDraft extends Equatable {
  const SaleDraft({
    required this.cart,
    required this.payments,
    this.cashSessionId,
    this.soldAt,
    this.orderId,
    this.orderNumber,
  });

  final Cart cart;

  /// They add up to the cart's total; only cash may hand over more.
  final List<SalePayment> payments;

  /// The open drawer session; [RegisterSale] fills it.
  final String? cashSessionId;

  /// The device's clock when it was charged; [RegisterSale] fills it.
  final DateTime? soldAt;

  /// Set when the sale charges an online order.
  final String? orderId;
  final int? orderNumber;

  SaleDraft copyWith({String? cashSessionId, DateTime? soldAt}) => SaleDraft(
    cart: cart,
    payments: payments,
    cashSessionId: cashSessionId ?? this.cashSessionId,
    soldAt: soldAt ?? this.soldAt,
    orderId: orderId,
    orderNumber: orderNumber,
  );

  /// Same draft, charging online order [orderId].
  SaleDraft forOrder({required String orderId, required int orderNumber}) =>
      SaleDraft(
        cart: cart,
        payments: payments,
        cashSessionId: cashSessionId,
        soldAt: soldAt,
        orderId: orderId,
        orderNumber: orderNumber,
      );

  @override
  List<Object?> get props => <Object?>[
    cart,
    payments,
    cashSessionId,
    soldAt,
    orderId,
    orderNumber,
  ];
}
