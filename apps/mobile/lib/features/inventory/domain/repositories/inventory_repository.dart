import '../../../../core/utils/result.dart';
import '../entities/stock_movement.dart';
import '../entities/stock_operations.dart';

/// The stock ledger: the only way the stock of a product changes.
abstract interface class InventoryRepository {
  /// Applies every draft or none (`insufficientStock` when one would leave
  /// the stock below zero) and returns the recorded movements. Only the
  /// demo moves stock this way for sales; with the backend the sale itself
  /// does it.
  Future<Result<List<StockMovement>>> recordMovements(
    List<StockMovementDraft> drafts,
  );

  /// Adds the received units as purchase movements.
  Future<Result<List<StockMovement>>> receive(GoodsReceipt receipt);

  /// Records [adjustment]; a count is turned into the difference with the
  /// stock the store holds (`noStockChange` when there is none).
  Future<Result<StockMovement>> adjust(StockAdjustment adjustment);

  /// Movements matching [query], newest first; [StockMovementQuery.limit]
  /// caps them (the product detail shows the latest few).
  Future<Result<List<StockMovement>>> getMovements(StockMovementQuery query);

  /// A page of the history of [query], continued from [cursor].
  Future<Result<StockMovementPage>> getMovementPage(
    StockMovementQuery query, {
    String? cursor,
  });
}
