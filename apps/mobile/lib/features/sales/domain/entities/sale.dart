import 'package:equatable/equatable.dart';

import '../../../../core/domain/payment_method.dart';
import 'sale_line.dart';
import 'sale_payment.dart';
import 'sale_return.dart';

/// Where the sale was made (`sales.channel`).
enum SaleChannel { pos, onlineOrder }

/// Where a sale stands after it was made.
enum SaleStatus { completed, cancelled, partiallyReturned, returned }

/// The customer a sale was made to, as the receipt shows them (kept even if
/// they were deleted later).
final class SaleCustomer extends Equatable {
  const SaleCustomer({
    required this.id,
    required this.name,
    this.phone,
    this.docNumber,
    this.isNit = false,
    this.invoiceName,
  });

  final String id;
  final String name;

  /// National number (`71234567`), for WhatsApp.
  final String? phone;

  /// CI or NIT printed on the receipt.
  final String? docNumber;
  final bool isNit;

  /// Business name to print instead of [name] ("razón social").
  final String? invoiceName;

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    phone,
    docNumber,
    isNit,
    invoiceName,
  ];
}

/// A completed sale, the source of the receipt and of the daily totals.
final class Sale extends Equatable {
  const Sale({
    required this.id,
    required this.number,
    required this.createdAt,
    required this.lines,
    required this.discount,
    required this.payments,
    required this.cashierName,
    this.cancellation,
    this.returns = const <SaleReturn>[],
    this.deliveryFee = 0,
    this.channel = SaleChannel.pos,
    this.orderId,
    this.orderNumber,
    this.cashSessionId,
    this.displayNumber,
    this.serverStatus,
    this.customer,
  });

  final String id;

  /// Sequential number of the branch, shown to the customer (`#0019`).
  final int number;
  final DateTime createdAt;
  final List<SaleLine> lines;
  final double discount;

  /// How it was paid; several methods add up to [total].
  final List<SalePayment> payments;
  final String cashierName;

  /// Set when the whole sale was cancelled ("Anulada").
  final SaleCancellation? cancellation;

  /// Returns of some of its units, oldest first.
  final List<SaleReturn> returns;

  /// Delivery charged with an online order; never refunded by a return.
  final double deliveryFee;
  final SaleChannel channel;

  /// The online order this sale charged, and its number for display.
  final String? orderId;
  final int? orderNumber;

  /// The drawer session it was charged in.
  final String? cashSessionId;

  /// As the server writes it (`#0019`); [formattedNumber] otherwise.
  final String? displayNumber;

  /// As the server reports it; worked out from the returns otherwise.
  final SaleStatus? serverStatus;

  /// Who it was sold to, when the cashier picked them.
  final SaleCustomer? customer;

  int get itemCount =>
      lines.fold(0, (int total, SaleLine line) => total + line.quantity);

  double get subtotal =>
      lines.fold(0, (double total, SaleLine line) => total + line.total);

  double get total =>
      (subtotal - discount).clamp(0, double.infinity) + deliveryFee;

  /// The method that paid the most of it (its icon in lists).
  PaymentMethod get paymentMethod => payments.isEmpty
      ? DemoPaymentMethods.cash
      : payments
            .reduce(
              (SalePayment a, SalePayment b) => b.amount > a.amount ? b : a,
            )
            .method;

  /// Paid by more than one method.
  bool get isSplit => payments.length > 1;

  /// Money handed over by the customer.
  double get amountReceived =>
      payments.fold(0, (double sum, SalePayment p) => sum + p.received);

  /// Change given back, never negative.
  double get change =>
      payments.fold(0, (double sum, SalePayment p) => sum + p.change);

  /// Whether [method] paid part of it (by id: sales keep a copy).
  bool paidWith(PaymentMethod method) =>
      payments.any((SalePayment p) => p.method.id == method.id);

  /// `#0019`
  String get formattedNumber =>
      displayNumber ?? '#${number.toString().padLeft(4, '0')}';

  bool get isCancelled => cancellation != null;

  SaleStatus get status {
    if (isCancelled) return SaleStatus.cancelled;
    if (serverStatus case final SaleStatus status) return status;
    final int returned = returns.fold(
      0,
      (int sum, SaleReturn saleReturn) => sum + saleReturn.units,
    );
    if (returned == 0) return SaleStatus.completed;
    return returned >= itemCount
        ? SaleStatus.returned
        : SaleStatus.partiallyReturned;
  }

  /// Units of line [index] already returned.
  int returnedQuantity(int index) =>
      _returnedLines(index)
          .fold(0, (int sum, SaleReturnLine line) => sum + line.quantity);

  /// Units of line [index] that can still be returned.
  int returnableQuantity(int index) =>
      lines[index].returnable ??
      lines[index].quantity - returnedQuantity(index);

  double get refundedTotal => returns.fold(
    0,
    (double sum, SaleReturn saleReturn) => sum + saleReturn.amount,
  );

  /// What line [index] finally cost: its total minus its share of the
  /// sale's discount (as the server prorated it, when it did).
  double lineNetTotal(int index) {
    if (lines[index].netTotal case final double net) return net;
    final double lineTotal = lines[index].total;
    if (discount <= 0 || subtotal <= 0) return lineTotal;
    return _round(lineTotal - discount * lineTotal / subtotal);
  }

  /// Money to refund for [quantity] more units of line [index]. The last
  /// units refund exactly what is left of the line, so rounding never makes
  /// the refunds add up to more (or less) than was paid. The server has
  /// the final word; this is what the return screen shows before saving.
  double refundFor(int index, int quantity) {
    final int remaining = returnableQuantity(index);
    if (quantity <= 0 || remaining <= 0) return 0;
    final double alreadyRefunded = _returnedLines(index)
        .fold(0, (double sum, SaleReturnLine line) => sum + line.amount);
    final double left = lineNetTotal(index) - alreadyRefunded;
    if (quantity >= remaining) return _round(left);
    return _round(lineNetTotal(index) * quantity / lines[index].quantity);
  }

  Iterable<SaleReturnLine> _returnedLines(int index) => returns
      .expand((SaleReturn saleReturn) => saleReturn.lines)
      .where((SaleReturnLine line) => line.saleLineId == lines[index].id);

  static double _round(double amount) => (amount * 100).roundToDouble() / 100;

  Sale copyWith({SaleCancellation? cancellation, List<SaleReturn>? returns}) =>
      Sale(
        id: id,
        number: number,
        createdAt: createdAt,
        lines: lines,
        discount: discount,
        payments: payments,
        cashierName: cashierName,
        cancellation: cancellation ?? this.cancellation,
        returns: returns ?? this.returns,
        deliveryFee: deliveryFee,
        channel: channel,
        orderId: orderId,
        orderNumber: orderNumber,
        cashSessionId: cashSessionId,
        displayNumber: displayNumber,
        // A local change: the status is worked out again.
        serverStatus: cancellation == null && returns == null
            ? serverStatus
            : null,
        customer: customer,
      );

  @override
  List<Object?> get props => <Object?>[
    id,
    number,
    createdAt,
    lines,
    discount,
    payments,
    cashierName,
    cancellation,
    returns,
    deliveryFee,
    channel,
    orderId,
    orderNumber,
    cashSessionId,
    displayNumber,
    serverStatus,
    customer,
  ];
}
