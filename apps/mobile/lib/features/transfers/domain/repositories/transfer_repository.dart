import '../../../../core/utils/result.dart';
import '../entities/stock_transfer.dart';

/// Transfers of stock between the branches of the business, seen from the
/// active branch: the demo keeps them in memory, the backend in
/// `/v1/stock-transfers`.
abstract interface class TransferRepository {
  /// Newest first; [direction] `null` means both.
  Future<Result<List<StockTransfer>>> getTransfers({
    TransferDirection? direction,
  });

  Future<Result<StockTransfer>> getTransfer(String id);

  /// Creates a draft from the active branch.
  Future<Result<StockTransfer>> create(TransferDraft draft);

  /// Takes the units out of the origin (`insufficientStock` if one line
  /// does not have them).
  Future<Result<StockTransfer>> send(String id);

  /// Puts what arrived into the destination; [lines] lists only the lines
  /// that did not arrive complete.
  Future<Result<StockTransfer>> receive(
    String id, {
    List<TransferLineReceipt> lines = const <TransferLineReceipt>[],
  });

  /// Cancels a draft.
  Future<Result<StockTransfer>> cancel(String id);

  /// Active branches the active one can send to.
  Future<Result<List<TransferBranch>>> getDestinations();
}
