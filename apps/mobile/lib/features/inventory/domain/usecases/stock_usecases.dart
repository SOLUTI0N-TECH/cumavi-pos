import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/stock_movement.dart';
import '../entities/stock_operations.dart';
import '../repositories/inventory_repository.dart';

export '../entities/stock_operations.dart';

/// "Ingreso de mercadería": adds the received units as purchase movements.
final class ReceiveStock implements UseCase<List<StockMovement>, GoodsReceipt> {
  const ReceiveStock(this._repository);

  final InventoryRepository _repository;

  @override
  Future<Result<List<StockMovement>>> call(GoodsReceipt input) async {
    if (input.lines.isEmpty) {
      return const Failed<List<StockMovement>>(
        ValidationFailure(FailureCode.emptyGoodsReceipt),
      );
    }
    for (final ReceivingLine line in input.lines) {
      if (line.quantity <= 0) {
        return const Failed<List<StockMovement>>(
          ValidationFailure(FailureCode.invalidStockQuantity),
        );
      }
      if ((line.unitCost ?? 0) < 0) {
        return const Failed<List<StockMovement>>(
          ValidationFailure(FailureCode.negativeCostPrice),
        );
      }
    }
    return _repository.receive(
      GoodsReceipt(
        lines: input.lines,
        supplierId: input.supplierId,
        supplierName: _clean(input.supplierName),
        note: _clean(input.note),
      ),
    );
  }
}

/// Records an adjustment with its reason. A count that matches the stock
/// changes nothing and is refused (`noStockChange`), so the history only
/// shows real changes; the store works the difference out with the stock
/// it holds.
final class AdjustStock implements UseCase<StockMovement, StockAdjustment> {
  const AdjustStock(this._repository);

  final InventoryRepository _repository;

  @override
  Future<Result<StockMovement>> call(StockAdjustment input) async {
    if (input.reason == null) {
      return const Failed<StockMovement>(
        ValidationFailure(FailureCode.adjustmentReasonRequired),
      );
    }
    if (input.quantity < 0 ||
        (input.mode != AdjustmentMode.count && input.quantity == 0)) {
      return const Failed<StockMovement>(
        ValidationFailure(FailureCode.invalidStockQuantity),
      );
    }
    return _repository.adjust(
      StockAdjustment(
        productId: input.productId,
        variantId: input.variantId,
        mode: input.mode,
        quantity: input.quantity,
        reason: input.reason,
        note: _clean(input.note),
      ),
    );
  }
}

/// Movements of the history screens.
final class GetStockMovements
    implements UseCase<List<StockMovement>, StockMovementQuery> {
  const GetStockMovements(this._repository);

  final InventoryRepository _repository;

  @override
  Future<Result<List<StockMovement>>> call(StockMovementQuery input) =>
      _repository.getMovements(input);
}

typedef StockMovementPageQuery = ({StockMovementQuery query, String? cursor});

/// A page of the history; the cursor of the previous page continues it.
final class GetStockMovementPage
    implements UseCase<StockMovementPage, StockMovementPageQuery> {
  const GetStockMovementPage(this._repository);

  final InventoryRepository _repository;

  @override
  Future<Result<StockMovementPage>> call(StockMovementPageQuery input) =>
      _repository.getMovementPage(input.query, cursor: input.cursor);
}

String? _clean(String? note) {
  final String trimmed = note?.trim() ?? '';
  return trimmed.isEmpty ? null : trimmed;
}
