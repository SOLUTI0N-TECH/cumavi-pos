import 'package:equatable/equatable.dart';

/// A cash drawer shift of one register. It stays open from the moment it is
/// opened until someone closes it; the close keeps what was expected and
/// the difference with the count.
final class CashSession extends Equatable {
  const CashSession({
    required this.id,
    required this.openedAt,
    required this.openingAmount,
    required this.openedByName,
    this.cashRegisterId = '',
    this.cashRegisterName = '',
    this.closedAt,
    this.closedByName,
    this.countedAmount,
    this.expectedAmount,
    this.difference,
    this.closingNote,
  });

  final String id;
  final String cashRegisterId;

  /// "Caja 1"
  final String cashRegisterName;
  final DateTime openedAt;

  /// Money placed in the drawer when opening.
  final double openingAmount;
  final String openedByName;
  final DateTime? closedAt;
  final String? closedByName;

  /// Cash counted when closing.
  final double? countedAmount;

  /// What the drawer should have held, once closed.
  final double? expectedAmount;

  /// `counted − expected`: negative means missing money.
  final double? difference;
  final String? closingNote;

  bool get isOpen => closedAt == null;

  Duration get elapsed => (closedAt ?? DateTime.now()).difference(openedAt);

  CashSession close({
    required DateTime closedAt,
    required double countedAmount,
    required String closedByName,
    double? expectedAmount,
    String? closingNote,
  }) {
    return CashSession(
      id: id,
      cashRegisterId: cashRegisterId,
      cashRegisterName: cashRegisterName,
      openedAt: openedAt,
      openingAmount: openingAmount,
      openedByName: openedByName,
      closedAt: closedAt,
      closedByName: closedByName,
      countedAmount: countedAmount,
      expectedAmount: expectedAmount,
      difference: expectedAmount == null
          ? null
          : countedAmount - expectedAmount,
      closingNote: closingNote,
    );
  }

  @override
  List<Object?> get props => <Object?>[
    id,
    cashRegisterId,
    cashRegisterName,
    openedAt,
    openingAmount,
    openedByName,
    closedAt,
    closedByName,
    countedAmount,
    expectedAmount,
    difference,
    closingNote,
  ];
}
