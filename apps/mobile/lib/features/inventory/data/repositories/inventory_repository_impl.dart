import '../../../../core/error/exceptions.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../domain/entities/stock_movement.dart';
import '../../domain/entities/stock_operations.dart';
import '../../domain/repositories/inventory_repository.dart';
import '../datasources/in_memory_inventory_data_source.dart';

/// The demo ledger: works out counts and pages itself.
final class InventoryRepositoryImpl implements InventoryRepository {
  const InventoryRepositoryImpl({
    required InventoryDataSource dataSource,
    required SessionRepository sessionRepository,
  }) : _dataSource = dataSource,
       _sessionRepository = sessionRepository;

  final InventoryDataSource _dataSource;
  final SessionRepository _sessionRepository;

  /// Movements per history page.
  static const int pageSize = 50;

  @override
  Future<Result<List<StockMovement>>> recordMovements(
    List<StockMovementDraft> drafts,
  ) async {
    if (drafts.isEmpty) {
      return const Success<List<StockMovement>>(<StockMovement>[]);
    }
    try {
      return Success<List<StockMovement>>(
        await _dataSource.insertMovements(
          drafts,
          userName: _sessionRepository.currentCashierName,
        ),
      );
    } on DataSourceException catch (exception) {
      return Failed<List<StockMovement>>(_failureOf(exception));
    }
  }

  @override
  Future<Result<List<StockMovement>>> receive(GoodsReceipt receipt) {
    final String? note = receipt.movementNote;
    return recordMovements(<StockMovementDraft>[
      for (final ReceivingLine line in receipt.lines)
        StockMovementDraft(
          productId: line.productId,
          variantId: line.variantId,
          delta: line.quantity,
          type: StockMovementType.purchase,
          unitCost: line.unitCost,
          note: note,
        ),
    ]);
  }

  @override
  Future<Result<StockMovement>> adjust(StockAdjustment adjustment) async {
    final int current;
    try {
      current = await _dataSource.stockOf(
        adjustment.productId,
        variantId: adjustment.variantId,
      );
    } on DataSourceException catch (exception) {
      return Failed<StockMovement>(_failureOf(exception));
    }
    final int delta = adjustment.deltaFrom(current);
    if (delta == 0) {
      return const Failed<StockMovement>(
        ValidationFailure(FailureCode.noStockChange),
      );
    }
    final Result<List<StockMovement>> recorded = await recordMovements(
      <StockMovementDraft>[
        StockMovementDraft(
          productId: adjustment.productId,
          variantId: adjustment.variantId,
          delta: delta,
          type: StockMovementType.adjustment,
          reason: adjustment.reason,
          note: adjustment.note,
        ),
      ],
    );
    return switch (recorded) {
      Success<List<StockMovement>>(:final List<StockMovement> value) =>
        Success<StockMovement>(value.single),
      Failed<List<StockMovement>>(:final Failure failure) =>
        Failed<StockMovement>(failure),
    };
  }

  @override
  Future<Result<List<StockMovement>>> getMovements(
    StockMovementQuery query,
  ) async {
    try {
      final List<StockMovement> movements = await _matching(query);
      final int? limit = query.limit;
      return Success<List<StockMovement>>(
        limit == null ? movements : movements.take(limit).toList(),
      );
    } on DataSourceException catch (exception) {
      return Failed<List<StockMovement>>(UnexpectedFailure(exception.code));
    }
  }

  /// The cursor is the offset of the next page.
  @override
  Future<Result<StockMovementPage>> getMovementPage(
    StockMovementQuery query, {
    String? cursor,
  }) async {
    try {
      final List<StockMovement> movements = await _matching(query);
      final int start = int.tryParse(cursor ?? '') ?? 0;
      final int size = query.limit ?? pageSize;
      final int end = start + size;
      return Success<StockMovementPage>(
        StockMovementPage(
          items: movements.skip(start).take(size).toList(),
          nextCursor: end < movements.length ? '$end' : null,
        ),
      );
    } on DataSourceException catch (exception) {
      return Failed<StockMovementPage>(UnexpectedFailure(exception.code));
    }
  }

  Future<List<StockMovement>> _matching(StockMovementQuery query) async =>
      (await _dataSource.fetchMovements()).where(query.matches).toList()..sort(
        (StockMovement a, StockMovement b) =>
            b.createdAt.compareTo(a.createdAt),
      );

  static Failure _failureOf(DataSourceException exception) =>
      switch (exception.code) {
        FailureCode.productNotFound => NotFoundFailure(
          exception.code,
          detail: exception.detail,
        ),
        _ => ConflictFailure(exception.code, detail: exception.detail),
      };
}
