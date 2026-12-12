import 'package:equatable/equatable.dart';

import '../../../sales/domain/entities/daily_sales_summary.dart';
import 'cash_session.dart';

/// Everything the close-drawer screen needs: the open session, its sales
/// (net of refunds) and cash movements, and what the drawer should hold.
///
/// [expectedAmount] is `null` for someone without `cash.view_expected`:
/// they count the drawer without knowing it (blind close).
final class CashCloseSummary extends Equatable {
  const CashCloseSummary({
    required this.session,
    required this.sales,
    this.cashIn = 0,
    this.cashOut = 0,
    this.expectedAmount,
  });

  final CashSession session;
  final DailySalesSummary sales;

  /// Cash put in and taken out of the drawer during the session.
  final double cashIn;
  final double cashOut;
  final double? expectedAmount;

  bool get isBlind => expectedAmount == null;

  /// `counted − expected` (negative means missing money); `null` in a blind
  /// close or while nothing is counted.
  double? differenceFor(double? countedCash) {
    final double? expected = expectedAmount;
    return countedCash == null || expected == null
        ? null
        : countedCash - expected;
  }

  @override
  List<Object?> get props => <Object?>[
    session,
    sales,
    cashIn,
    cashOut,
    expectedAmount,
  ];
}
