import '../../../../core/utils/result.dart';
import '../entities/cart.dart';
import '../entities/daily_sales_summary.dart';
import '../entities/receipt.dart';
import '../entities/sale.dart';
import '../entities/sale_draft.dart';
import '../entities/sale_query.dart';
import '../entities/sale_quote.dart';
import '../entities/sale_return.dart';

/// Stores sales and answers the aggregations the app needs. The store
/// numbers each sale and moves the stock: selling takes the units out,
/// cancelling and restocked returns put them back.
abstract interface class SalesRepository {
  /// What [cart] costs now; nothing is saved.
  Future<Result<SaleQuote>> quote(Cart cart);

  /// Stores the sale; `priceChanged` when a price moved since [quote].
  Future<Result<Sale>> registerSale(SaleDraft draft);

  Future<Result<Sale>> getSaleById(String id);

  /// Sales matching [query], newest first (with the backend, the first
  /// page only).
  Future<Result<List<Sale>>> getSales(SaleQuery query);

  /// A page of the sales matching [query], continued from [cursor].
  Future<Result<SalePage>> getSalePage(SaleQuery query, {String? cursor});

  /// Marks the whole sale as cancelled by the current cashier.
  Future<Result<Sale>> cancelSale(String saleId, {required String reason});

  /// Stores a return of some units; it gets the next return number.
  Future<Result<SaleReturn>> registerReturn(SaleReturnDraft draft);

  /// The branch printed on the receipt of sale [saleId].
  Future<Result<ReceiptBranch?>> getReceiptBranch(String saleId);

  Future<Result<DailySalesSummary>> getDailySummary(DateTime date);

  /// Sales registered after [moment], used when closing the cash drawer.
  /// Like [getDailySummary], cancelled sales are left out and refunds made
  /// in the period are subtracted by method.
  Future<Result<DailySalesSummary>> getSummarySince(DateTime moment);
}
