import 'package:equatable/equatable.dart';

/// Money put into (`cashIn`) or taken out of (`cashOut`) the drawer
/// outside a sale.
enum CashMovementType {
  cashIn('in'),
  cashOut('out');

  const CashMovementType(this.apiName);

  final String apiName;
}

/// Why money went in or out. Each kind has its own reasons.
enum CashMovementReason {
  /// More change for the drawer.
  changeFund,

  /// A store expense paid from the drawer.
  expense,

  /// Cash taken to the bank or the safe.
  withdrawal,
  supplierPayment,
  other;

  static List<CashMovementReason> allowedFor(CashMovementType type) =>
      switch (type) {
        CashMovementType.cashIn => const <CashMovementReason>[
          changeFund,
          other,
        ],
        CashMovementType.cashOut => const <CashMovementReason>[
          expense,
          withdrawal,
          supplierPayment,
          other,
        ],
      };
}

/// One entry or exit of cash of a session, with who did it.
final class CashMovement extends Equatable {
  const CashMovement({
    required this.id,
    required this.type,
    required this.amount,
    required this.reason,
    required this.userName,
    required this.createdAt,
    this.description,
    this.photoUrl,
  });

  final String id;
  final CashMovementType type;
  final double amount;
  final CashMovementReason reason;
  final String? description;

  /// The receipt's photo, when one was taken.
  final String? photoUrl;
  final String userName;
  final DateTime createdAt;

  /// [amount] with its sign: positive in, negative out.
  double get signedAmount => type == CashMovementType.cashIn ? amount : -amount;

  @override
  List<Object?> get props => <Object?>[
    id,
    type,
    amount,
    reason,
    description,
    photoUrl,
    userName,
    createdAt,
  ];
}

/// A movement to record; [photoPath] is a local photo of the receipt.
final class CashMovementDraft extends Equatable {
  const CashMovementDraft({
    required this.type,
    required this.amount,
    required this.reason,
    this.description,
    this.photoPath,
  });

  final CashMovementType type;
  final double amount;
  final CashMovementReason reason;
  final String? description;
  final String? photoPath;

  @override
  List<Object?> get props => <Object?>[
    type,
    amount,
    reason,
    description,
    photoPath,
  ];
}
