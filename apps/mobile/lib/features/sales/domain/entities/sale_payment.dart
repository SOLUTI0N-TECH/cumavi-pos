import 'package:equatable/equatable.dart';

import '../../../../core/domain/payment_method.dart';

/// One payment of a sale: a sale may be paid by several methods ("Bs 100
/// en efectivo y Bs 68 por QR").
final class SalePayment extends Equatable {
  const SalePayment({
    required this.method,
    required this.amount,
    this.tendered,
    this.reference,
  });

  final PaymentMethod method;

  /// What this payment covers of the sale.
  final double amount;

  /// Cash handed over (only cash gives change); `null` means exact.
  final double? tendered;

  /// Transfer or voucher number, when the method asks for it.
  final String? reference;

  double get received => tendered ?? amount;

  double get change =>
      method.isCash ? (received - amount).clamp(0, double.infinity) : 0;

  @override
  List<Object?> get props => <Object?>[method, amount, tendered, reference];
}
