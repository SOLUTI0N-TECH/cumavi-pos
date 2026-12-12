import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/cart.dart';
import '../entities/receipt.dart';
import '../entities/sale.dart';
import '../entities/sale_query.dart';
import '../entities/sale_quote.dart';
import '../repositories/sales_repository.dart';

/// Past sales matching a [SaleQuery], newest first.
final class GetSales implements UseCase<List<Sale>, SaleQuery> {
  const GetSales(this._repository);

  final SalesRepository _repository;

  @override
  Future<Result<List<Sale>>> call(SaleQuery input) =>
      _repository.getSales(input);
}

typedef SalePageQuery = ({SaleQuery query, String? cursor});

/// A page of the history; the cursor of the previous page continues it.
final class GetSalePage implements UseCase<SalePage, SalePageQuery> {
  const GetSalePage(this._repository);

  final SalesRepository _repository;

  @override
  Future<Result<SalePage>> call(SalePageQuery input) =>
      _repository.getSalePage(input.query, cursor: input.cursor);
}

/// What the cart costs now, priced by the store (`POST /sales/quote`).
final class QuoteSale implements UseCase<SaleQuote, Cart> {
  const QuoteSale(this._repository);

  final SalesRepository _repository;

  @override
  Future<Result<SaleQuote>> call(Cart input) => _repository.quote(input);
}

/// Completes a receipt with the branch it was sold in. Best effort: a
/// receipt without it is still printed.
final class PrepareReceipt {
  const PrepareReceipt(this._repository);

  final SalesRepository _repository;

  Future<Receipt> call(Receipt receipt) async {
    if (receipt.branch != null) return receipt;
    final Result<ReceiptBranch?> branch = await _repository.getReceiptBranch(
      receipt.saleId,
    );
    return receipt.withBranch(branch.valueOrNull);
  }
}

/// One sale, for its detail screen.
final class GetSale implements UseCase<Sale, String> {
  const GetSale(this._repository);

  final SalesRepository _repository;

  @override
  Future<Result<Sale>> call(String saleId) => _repository.getSaleById(saleId);
}
