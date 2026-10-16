import 'package:equatable/equatable.dart';

/// Kinds of payment. Every business has one cash method; the rest it sets
/// up itself. Icons and colors come from the kind.
enum PaymentMethodType {
  cash,
  qr,
  card,
  bankTransfer,
  other;

  /// The API spelling (`bankTransfer`); the registration body uses the
  /// database one (`bank_transfer`).
  String get apiName => name;
}

/// A way the business takes payments ("Efectivo", "QR Banco Unión"…).
/// Shared by sales, the cash drawer, the dashboard and the online store, so
/// it lives in `core/domain`. Sales keep a copy, so their receipts read the
/// same after a method is renamed.
final class PaymentMethod extends Equatable {
  const PaymentMethod({
    required this.id,
    required this.name,
    required this.type,
    this.isActive = true,
    this.showOnline = true,
    this.requiresReference = false,
    this.details,
    this.qrUrl,
    this.sortOrder = 0,
  });

  final String id;
  final String name;
  final PaymentMethodType type;
  final bool isActive;

  /// Offered on the online store.
  final bool showOnline;

  /// The cashier must type the transfer or voucher number.
  final bool requiresReference;

  /// What the customer needs to pay (account number, holder…).
  final String? details;

  /// Image of the QR to scan, for QR methods.
  final String? qrUrl;
  final int sortOrder;

  bool get isCash => type == PaymentMethodType.cash;

  /// Only cash movements change the physical money in the drawer.
  bool get affectsCashDrawer => isCash;

  PaymentMethod copyWith({
    String? name,
    bool? isActive,
    bool? showOnline,
    bool? requiresReference,
    String? Function()? details,
    String? Function()? qrUrl,
    int? sortOrder,
  }) => PaymentMethod(
    id: id,
    name: name ?? this.name,
    type: type,
    isActive: isActive ?? this.isActive,
    showOnline: showOnline ?? this.showOnline,
    requiresReference: requiresReference ?? this.requiresReference,
    details: details == null ? this.details : details(),
    qrUrl: qrUrl == null ? this.qrUrl : qrUrl(),
    sortOrder: sortOrder ?? this.sortOrder,
  );

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    type,
    isActive,
    showOnline,
    requiresReference,
    details,
    qrUrl,
    sortOrder,
  ];
}

/// The methods of the demo business (and the defaults of a new one).
abstract final class DemoPaymentMethods {
  static const PaymentMethod cash = PaymentMethod(
    id: 'pm-cash',
    name: 'Efectivo',
    type: PaymentMethodType.cash,
  );

  static const PaymentMethod qr = PaymentMethod(
    id: 'pm-qr',
    name: 'QR',
    type: PaymentMethodType.qr,
    sortOrder: 1,
  );

  static const PaymentMethod card = PaymentMethod(
    id: 'pm-card',
    name: 'Tarjeta',
    type: PaymentMethodType.card,
    showOnline: false,
    sortOrder: 2,
  );

  static const PaymentMethod bankTransfer = PaymentMethod(
    id: 'pm-transfer',
    name: 'Transferencia',
    type: PaymentMethodType.bankTransfer,
    requiresReference: true,
    sortOrder: 3,
  );

  static const List<PaymentMethod> all = <PaymentMethod>[
    cash,
    qr,
    card,
    bankTransfer,
  ];

  /// The demo method of [type] ("Otro" when it has none).
  static PaymentMethod ofType(PaymentMethodType type) =>
      all.where((PaymentMethod method) => method.type == type).firstOrNull ??
      PaymentMethod(id: 'pm-${type.name}', name: 'Otro', type: type);
}
