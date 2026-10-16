import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../../cash_register/domain/entities/cash_session.dart';
import '../../../cash_register/domain/repositories/cash_register_repository.dart';
import '../entities/sale.dart';
import '../entities/sale_line.dart';
import '../entities/sale_payment.dart';
import '../entities/sale_return.dart';
import '../repositories/sales_repository.dart';

/// Rules shared by the detail screen (to offer the actions) and the use
/// cases (to enforce them).
abstract final class SaleCorrectionRules {
  /// Days to return units unless the business sets its own.
  static const int defaultReturnWindowDays = 30;

  /// A sale can be cancelled while the cash session it happened in is open,
  /// so the drawer can still give the money back and the close is right.
  static Failure? cancelBlocker(
    Sale sale,
    CashSession? session, {
    DateTime? now,
  }) {
    if (sale.isCancelled) {
      return const ConflictFailure(FailureCode.saleAlreadyCancelled);
    }
    if (sale.returns.isNotEmpty) {
      return const ConflictFailure(FailureCode.saleHasReturns);
    }
    final bool inOpenSession = switch (sale.cashSessionId) {
      // Charged in a known session: it must be the open one.
      final String sessionId => session?.id == sessionId && session!.isOpen,
      // Sold without a drawer: only the same local day.
      null => _sameDay(sale.createdAt, now ?? DateTime.now()),
    };
    if (!inOpenSession) {
      return const ConflictFailure(FailureCode.saleCancelWindowClosed);
    }
    return null;
  }

  static Failure? returnBlocker(
    Sale sale,
    DateTime now, {
    int windowDays = defaultReturnWindowDays,
  }) {
    if (sale.isCancelled) {
      return const ConflictFailure(FailureCode.saleAlreadyCancelled);
    }
    final DateTime lastDay = DateTime(
      sale.createdAt.year,
      sale.createdAt.month,
      sale.createdAt.day + windowDays + 1,
    );
    if (!now.isBefore(lastDay)) {
      return const ConflictFailure(FailureCode.returnWindowClosed);
    }
    final bool anyLeft = <int>[
      for (int i = 0; i < sale.lines.length; i++) sale.returnableQuantity(i),
    ].any((int left) => left > 0);
    if (!anyLeft) {
      return const ConflictFailure(FailureCode.returnQuantityExceeded);
    }
    return null;
  }

  static bool _sameDay(DateTime a, DateTime b) =>
      a.year == b.year && a.month == b.month && a.day == b.day;

  /// Methods the money can go back by: those the sale was paid with, or
  /// [cash] (the business's cash method).
  static List<PaymentMethod> refundMethodsFor(
    Sale sale, {
    PaymentMethod? cash,
  }) {
    final Map<String, PaymentMethod> methods = <String, PaymentMethod>{
      for (final SalePayment payment in sale.payments)
        payment.method.id: payment.method,
    };
    if (cash != null) methods.putIfAbsent(cash.id, () => cash);
    return methods.values.toList();
  }

  /// Whether the money of [sale] may go back by [method].
  static bool canRefundBy(Sale sale, PaymentMethod method) =>
      sale.paidWith(method) || method.isCash;
}

/// Input of [CancelSale].
final class SaleCancellationRequest {
  const SaleCancellationRequest({required this.saleId, required this.reason});

  final String saleId;
  final String reason;
}

/// "Anular": the whole sale leaves the totals and its units go back to the
/// stock.
final class CancelSale implements UseCase<Sale, SaleCancellationRequest> {
  const CancelSale({
    required SalesRepository salesRepository,
    required CashRegisterRepository cashRegisterRepository,
  }) : _salesRepository = salesRepository,
       _cashRegisterRepository = cashRegisterRepository;

  final SalesRepository _salesRepository;
  final CashRegisterRepository _cashRegisterRepository;

  @override
  Future<Result<Sale>> call(SaleCancellationRequest input) async {
    final String reason = input.reason.trim();
    if (reason.isEmpty) {
      return const Failed<Sale>(ValidationFailure(FailureCode.reasonRequired));
    }
    final Result<Sale> saleResult = await _salesRepository.getSaleById(
      input.saleId,
    );
    if (saleResult case Failed<Sale>()) return saleResult;
    final Result<CashSession?> sessionResult = await _cashRegisterRepository
        .getCurrentSession();
    if (sessionResult case Failed<CashSession?>(:final Failure failure)) {
      return Failed<Sale>(failure);
    }

    final Sale sale = saleResult.valueOrNull!;
    final Failure? blocker = SaleCorrectionRules.cancelBlocker(
      sale,
      sessionResult.valueOrNull,
      now: DateTime.now(),
    );
    if (blocker != null) return Failed<Sale>(blocker);

    // The store gives the units back to the stock.
    return _salesRepository.cancelSale(sale.id, reason: reason);
  }
}

/// Units of one line to give back.
final class ReturnItem {
  const ReturnItem({
    required this.lineIndex,
    required this.quantity,
    this.restock = true,
  });

  final int lineIndex;
  final int quantity;
  final bool restock;
}

/// Input of [RegisterReturn].
final class SaleReturnRequest {
  const SaleReturnRequest({
    required this.saleId,
    required this.items,
    required this.refundMethod,
    required this.reason,
  });

  final String saleId;
  final List<ReturnItem> items;
  final PaymentMethod refundMethod;
  final String reason;
}

/// "Devolver": some units come back, the money goes back (discount
/// prorated) and, when they can be sold again, the units return to stock.
final class RegisterReturn implements UseCase<SaleReturn, SaleReturnRequest> {
  RegisterReturn({
    required SalesRepository salesRepository,
    required CashRegisterRepository cashRegisterRepository,
    DateTime Function()? clock,
    int Function()? returnWindowDays,
  }) : _salesRepository = salesRepository,
       _cashRegisterRepository = cashRegisterRepository,
       _clock = clock ?? DateTime.now,
       _returnWindowDays =
           returnWindowDays ??
           (() => SaleCorrectionRules.defaultReturnWindowDays);

  final SalesRepository _salesRepository;
  final CashRegisterRepository _cashRegisterRepository;
  final DateTime Function() _clock;

  /// The business's return window.
  final int Function() _returnWindowDays;

  @override
  Future<Result<SaleReturn>> call(SaleReturnRequest input) async {
    final String reason = input.reason.trim();
    if (reason.isEmpty) {
      return const Failed<SaleReturn>(
        ValidationFailure(FailureCode.reasonRequired),
      );
    }
    final List<ReturnItem> items = input.items
        .where((ReturnItem item) => item.quantity > 0)
        .toList();
    if (items.isEmpty) {
      return const Failed<SaleReturn>(
        ValidationFailure(FailureCode.emptyReturn),
      );
    }

    // The refund leaves the drawer (or is recorded) in an open session.
    final CashSession? session;
    switch (await _cashRegisterRepository.getCurrentSession()) {
      case Failed<CashSession?>(:final Failure failure):
        return Failed<SaleReturn>(failure);
      case Success<CashSession?>(:final CashSession? value):
        session = value;
    }
    if (session == null || !session.isOpen) {
      return const Failed<SaleReturn>(
        ConflictFailure(FailureCode.cashSessionRequired),
      );
    }

    final Result<Sale> saleResult = await _salesRepository.getSaleById(
      input.saleId,
    );
    if (saleResult case Failed<Sale>(:final Failure failure)) {
      return Failed<SaleReturn>(failure);
    }
    final Sale sale = saleResult.valueOrNull!;
    final Failure? blocker = SaleCorrectionRules.returnBlocker(
      sale,
      _clock(),
      windowDays: _returnWindowDays(),
    );
    if (blocker != null) return Failed<SaleReturn>(blocker);
    if (!SaleCorrectionRules.canRefundBy(sale, input.refundMethod)) {
      return const Failed<SaleReturn>(
        ValidationFailure(FailureCode.invalidRefundMethod),
      );
    }

    final List<SaleReturnLine> lines = <SaleReturnLine>[];
    for (final ReturnItem item in items) {
      if (item.lineIndex < 0 ||
          item.lineIndex >= sale.lines.length ||
          item.quantity > sale.returnableQuantity(item.lineIndex)) {
        return const Failed<SaleReturn>(
          ValidationFailure(FailureCode.returnQuantityExceeded),
        );
      }
      final SaleLine line = sale.lines[item.lineIndex];
      lines.add(
        SaleReturnLine(
          saleLineId: line.id,
          productId: line.productId,
          productName: line.productName,
          variantId: line.variantId,
          variantLabel: line.variantLabel,
          quantity: item.quantity,
          amount: sale.refundFor(item.lineIndex, item.quantity),
          restock: item.restock,
        ),
      );
    }

    // The store refunds and puts the restocked units back.
    return _salesRepository.registerReturn(
      SaleReturnDraft(
        saleId: sale.id,
        lines: lines,
        refundMethod: input.refundMethod,
        reason: reason,
        cashSessionId: session.id,
      ),
    );
  }
}
