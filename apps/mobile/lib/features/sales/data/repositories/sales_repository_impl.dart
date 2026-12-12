import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/exceptions.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/entities/membership.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../../inventory/domain/entities/stock_movement.dart';
import '../../domain/entities/cart.dart';
import '../../domain/entities/cart_line.dart';
import '../../domain/entities/daily_sales_summary.dart';
import '../../domain/entities/receipt.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_draft.dart';
import '../../domain/entities/sale_line.dart';
import '../../domain/entities/sale_payment.dart';
import '../../domain/entities/sale_query.dart';
import '../../domain/entities/sale_quote.dart';
import '../../domain/entities/sale_return.dart';
import '../../domain/repositories/sales_repository.dart';
import '../datasources/sales_data_source.dart';

/// Records stock movements, all or none (`InventoryRepository`).
typedef StockRecorder = Future<Result<List<StockMovement>>> Function(
  List<StockMovementDraft>,
);

/// The demo sales: it numbers them, moves their stock (as the backend
/// does) and aggregates them into the summaries the app displays.
final class SalesRepositoryImpl implements SalesRepository {
  const SalesRepositoryImpl({
    required SalesDataSource dataSource,
    required SessionRepository sessionRepository,
    StockRecorder? recordStock,
  }) : _dataSource = dataSource,
       _sessionRepository = sessionRepository,
       _recordStock = recordStock;

  final SalesDataSource _dataSource;
  final SessionRepository _sessionRepository;

  /// `null` leaves the stock alone (tests of the sales alone).
  final StockRecorder? _recordStock;

  /// Moves [drafts]; a failure (`insufficientStock`…) is thrown.
  Future<void> _move(List<StockMovementDraft> drafts) async {
    final StockRecorder? record = _recordStock;
    if (record == null || drafts.isEmpty) return;
    if (await record(drafts) case Failed<List<StockMovement>>(
      :final Failure failure,
    )) {
      throw DataSourceException(failure.code, detail: failure.detail);
    }
  }

  /// The demo knows the branch only by its name.
  @override
  Future<Result<ReceiptBranch?>> getReceiptBranch(String saleId) async =>
      Success<ReceiptBranch?>(switch (_sessionRepository.activeBranch) {
        final BranchRef branch => ReceiptBranch(name: branch.name),
        null => null,
      });

  /// Sales per history page.
  static const int pageSize = 50;

  /// The demo prices do not move: the cart's own.
  @override
  Future<Result<SaleQuote>> quote(Cart cart) async => Success<SaleQuote>(
    SaleQuote(
      subtotal: cart.subtotal,
      discount: cart.discount,
      total: cart.total,
      lines: <QuotedLine>[
        for (final CartLine line in cart.lines)
          QuotedLine(
            productId: line.product.id,
            variantId: line.variant?.id,
            unitPrice: line.unitPrice,
            stock: line.availableStock,
          ),
      ],
    ),
  );

  /// Pages of [pageSize]; the cursor is the offset of the next one.
  @override
  Future<Result<SalePage>> getSalePage(
    SaleQuery query, {
    String? cursor,
  }) async {
    final Result<List<Sale>> all = await getSales(query);
    if (all case Failed<List<Sale>>(:final Failure failure)) {
      return Failed<SalePage>(failure);
    }
    final List<Sale> sales = all.valueOrNull!;
    final int start = int.tryParse(cursor ?? '') ?? 0;
    final int end = start + pageSize;
    return Success<SalePage>(
      SalePage(
        items: sales.skip(start).take(pageSize).toList(),
        nextCursor: end < sales.length ? '$end' : null,
      ),
    );
  }

  @override
  Future<Result<Sale>> registerSale(SaleDraft draft) => _call(() async {
    final String id = 'sale-${DateTime.now().microsecondsSinceEpoch}';
    // The units leave first: without stock nothing is saved.
    await _move(<StockMovementDraft>[
      for (final line in draft.cart.lines)
        StockMovementDraft(
          productId: line.product.id,
          variantId: line.variant?.id,
          delta: -line.quantity,
          type: StockMovementType.sale,
          saleId: id,
        ),
    ]);
    return _dataSource.insertSale(
      id,
      draft,
      cashierName: _sessionRepository.currentCashierName,
    );
  });

  @override
  Future<Result<Sale>> getSaleById(String id) async {
    try {
      final List<Sale> sales = await _dataSource.fetchSales();
      final Sale? sale = sales
          .where((Sale candidate) => candidate.id == id)
          .firstOrNull;
      if (sale == null) {
        return const Failed<Sale>(NotFoundFailure(FailureCode.saleNotFound));
      }
      return Success<Sale>(sale);
    } on DataSourceException catch (exception) {
      return Failed<Sale>(UnexpectedFailure(exception.code));
    }
  }

  @override
  Future<Result<List<Sale>>> getSales(SaleQuery query) async {
    try {
      final List<Sale> sales =
          (await _dataSource.fetchSales()).where(query.matches).toList()
            ..sort((Sale a, Sale b) => b.createdAt.compareTo(a.createdAt));
      return Success<List<Sale>>(sales);
    } on DataSourceException catch (exception) {
      return Failed<List<Sale>>(UnexpectedFailure(exception.code));
    }
  }

  @override
  Future<Result<Sale>> cancelSale(String saleId, {required String reason}) =>
      _call(() async {
        final Sale cancelled = await _dataSource.cancelSale(
          saleId,
          reason: reason,
          cancelledBy: _sessionRepository.currentCashierName,
        );
        await _move(<StockMovementDraft>[
          for (final SaleLine line in cancelled.lines)
            StockMovementDraft(
              productId: line.productId,
              variantId: line.variantId,
              delta: line.quantity,
              type: StockMovementType.cancellation,
              saleId: saleId,
              note: reason,
            ),
        ]);
        return cancelled;
      });

  @override
  Future<Result<SaleReturn>> registerReturn(SaleReturnDraft draft) =>
      _call(() async {
        final SaleReturn saved = await _dataSource.insertReturn(
          draft,
          cashierName: _sessionRepository.currentCashierName,
        );
        await _move(<StockMovementDraft>[
          for (final SaleReturnLine line in saved.lines)
            if (line.restock)
              StockMovementDraft(
                productId: line.productId,
                variantId: line.variantId,
                delta: line.quantity,
                type: StockMovementType.saleReturn,
                saleId: draft.saleId,
                note: draft.reason,
              ),
        ]);
        return saved;
      });

  Future<Result<T>> _call<T>(Future<T> Function() action) async {
    try {
      return Success<T>(await action());
    } on DataSourceException catch (exception) {
      return Failed<T>(switch (exception.code) {
        FailureCode.saleNotFound => NotFoundFailure(exception.code),
        _ => ConflictFailure(exception.code, detail: exception.detail),
      });
    }
  }

  @override
  Future<Result<DailySalesSummary>> getDailySummary(DateTime date) async {
    return _summarize(
      date: date,
      inPeriod: (DateTime moment) => _isSameDay(moment, date),
    );
  }

  @override
  Future<Result<DailySalesSummary>> getSummarySince(DateTime moment) async {
    return _summarize(
      date: moment,
      inPeriod: (DateTime at) => !at.isBefore(moment),
    );
  }

  Future<Result<DailySalesSummary>> _summarize({
    required DateTime date,
    required bool Function(DateTime moment) inPeriod,
  }) async {
    try {
      final List<Sale> all = await _dataSource.fetchSales();
      // A cancelled sale never happened for the totals.
      final List<Sale> sales = all
          .where((Sale sale) => !sale.isCancelled && inPeriod(sale.createdAt))
          .toList();
      // Refunds count when they are made, whatever day the sale was.
      final List<SaleReturn> refunds = all
          .expand((Sale sale) => sale.returns)
          .where((SaleReturn refund) => inPeriod(refund.createdAt))
          .toList();

      // Sales keep a copy of their method: group them by its id.
      final Map<String, PaymentMethod> byId = <String, PaymentMethod>{};
      PaymentMethod keyOf(PaymentMethod method) =>
          byId.putIfAbsent(method.id, () => method);
      final Map<PaymentMethod, double> totals = <PaymentMethod, double>{};
      int soldUnits = 0;
      for (final Sale sale in sales) {
        // Each payment counts for its method (the delivery is in them).
        for (final SalePayment payment in sale.payments) {
          totals.update(
            keyOf(payment.method),
            (double current) => current + payment.amount,
            ifAbsent: () => payment.amount,
          );
        }
        soldUnits += sale.itemCount;
      }
      final Map<PaymentMethod, double> refunded = <PaymentMethod, double>{};
      for (final SaleReturn refund in refunds) {
        refunded.update(
          keyOf(refund.refundMethod),
          (double current) => current + refund.amount,
          ifAbsent: () => refund.amount,
        );
        totals.update(
          keyOf(refund.refundMethod),
          (double current) => current - refund.amount,
          ifAbsent: () => -refund.amount,
        );
      }

      return Success<DailySalesSummary>(
        DailySalesSummary(
          date: date,
          saleCount: sales.length,
          soldUnits: soldUnits,
          totalsByMethod: totals,
          refundCount: refunds.length,
          refundsByMethod: refunded,
        ),
      );
    } on DataSourceException catch (exception) {
      return Failed<DailySalesSummary>(UnexpectedFailure(exception.code));
    }
  }

  bool _isSameDay(DateTime a, DateTime b) =>
      a.year == b.year && a.month == b.month && a.day == b.day;
}
