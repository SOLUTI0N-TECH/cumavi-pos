import 'package:equatable/equatable.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../domain/entities/cart.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_payment.dart';
import '../../domain/usecases/payment_rules.dart';

enum CheckoutStatus { editing, submitting, completed, failure }

/// One payment being entered: its method, what it covers and, for cash,
/// what was handed over.
final class PaymentEntry extends Equatable {
  const PaymentEntry({
    required this.key,
    required this.method,
    required this.amount,
    this.tendered,
    this.reference = '',
  });

  /// Keeps its fields on screen while others are added or removed.
  final int key;
  final PaymentMethod method;
  final double amount;

  /// Cash handed over; `null` means the exact amount.
  final double? tendered;
  final String reference;

  PaymentEntry copyWith({
    PaymentMethod? method,
    double? amount,
    double? Function()? tendered,
    String? reference,
  }) => PaymentEntry(
    key: key,
    method: method ?? this.method,
    amount: amount ?? this.amount,
    tendered: tendered == null ? this.tendered : tendered(),
    reference: reference ?? this.reference,
  );

  SalePayment toPayment() => SalePayment(
    method: method,
    amount: amount,
    tendered: method.isCash ? tendered : null,
    reference: reference.trim().isEmpty ? null : reference.trim(),
  );

  @override
  List<Object?> get props => <Object?>[
    key,
    method,
    amount,
    tendered,
    reference,
  ];
}

final class CheckoutState extends Equatable {
  const CheckoutState({
    required this.cart,
    required this.payments,
    this.methods = const <PaymentMethod>[],
    this.status = CheckoutStatus.editing,
    this.updatedPrices = 0,
    this.sale,
    this.failure,
    this.allowCustomer = false,
    this.customer,
  });

  final Cart cart;

  /// One, or several when the customer splits the payment.
  final List<PaymentEntry> payments;

  /// The business's active methods, in its order.
  final List<PaymentMethod> methods;
  final CheckoutStatus status;

  /// Products whose price the server changed since they were added.
  final int updatedPrices;

  /// Set once the sale is registered.
  final Sale? sale;
  final Failure? failure;

  /// A counter sale may name its customer; an online order has its own.
  final bool allowCustomer;
  final SaleCustomer? customer;

  double get total => cart.total;

  bool get isSplit => payments.length > 1;

  /// The (first) method, for the single-payment layout.
  PaymentMethod get paymentMethod => payments.first.method;

  bool get isCashPayment => !isSplit && paymentMethod.affectsCashDrawer;

  /// Cash handed over in a single payment; `null` means exact.
  double? get amountReceived => payments.first.tendered;

  double get effectiveAmountReceived => payments.first.tendered ?? total;

  double get paid =>
      payments.fold(0, (double sum, PaymentEntry entry) => sum + entry.amount);

  /// Still to cover (negative when the payments go over).
  double get remaining => _round(total - paid);

  List<SalePayment> get salePayments =>
      payments.map((PaymentEntry entry) => entry.toPayment()).toList();

  double get change => salePayments.fold(
    0,
    (double sum, SalePayment payment) => sum + payment.change,
  );

  bool get hasEnoughCash => payments.every(
    (PaymentEntry entry) =>
        entry.tendered == null || entry.tendered! + 0.005 >= entry.amount,
  );

  /// Why it cannot be confirmed yet, the same check as the backend.
  Failure? get paymentProblem => PaymentRules.validate(total, salePayments);

  bool get canConfirm =>
      cart.isNotEmpty &&
      paymentProblem == null &&
      status != CheckoutStatus.submitting;

  /// Another payment can be added (the backend takes up to ten).
  bool get canAddPayment => payments.length < 10 && methods.length > 1;

  static double _round(double amount) => (amount * 100).roundToDouble() / 100;

  CheckoutState copyWith({
    Cart? cart,
    List<PaymentEntry>? payments,
    List<PaymentMethod>? methods,
    CheckoutStatus? status,
    int? updatedPrices,
    Sale? sale,
    Failure? failure,
    SaleCustomer? Function()? customer,
  }) {
    return CheckoutState(
      cart: cart ?? this.cart,
      payments: payments ?? this.payments,
      methods: methods ?? this.methods,
      status: status ?? this.status,
      updatedPrices: updatedPrices ?? this.updatedPrices,
      sale: sale ?? this.sale,
      failure: failure,
      allowCustomer: allowCustomer,
      customer: customer == null ? this.customer : customer(),
    );
  }

  @override
  List<Object?> get props => <Object?>[
    cart,
    payments,
    methods,
    status,
    updatedPrices,
    sale,
    failure,
    allowCustomer,
    customer,
  ];
}
