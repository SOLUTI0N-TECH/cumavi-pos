import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/network/json.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/stock_movement.dart';
import '../../domain/entities/stock_operations.dart';
import '../../domain/repositories/inventory_repository.dart';

/// [InventoryRepository] against `/v1/stock-movements`, in the active
/// branch. The server applies every movement under a lock: a count is sent
/// as `countedQuantity` and it works the difference out.
final class RemoteInventoryRepository implements InventoryRepository {
  RemoteInventoryRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  /// Movements per history page.
  static const int pageSize = 50;

  /// With the backend a sale, a cancellation or a return moves the stock
  /// itself, so there is nothing left to record here.
  @override
  Future<Result<List<StockMovement>>> recordMovements(
    List<StockMovementDraft> drafts,
  ) async => const Success<List<StockMovement>>(<StockMovement>[]);

  @override
  Future<Result<List<StockMovement>>> receive(GoodsReceipt receipt) =>
      guardApi(() async {
        final String? note = receipt.movementNote;
        return _record(<String, Object?>{
          'kind': 'receipt',
          // With a supplier of the business the server keeps its name.
          if (receipt.supplierId case final String id)
            'supplierId': id
          else
            'supplierName': ?receipt.supplierName,
          'note': ?receipt.note,
          'lines': <Json>[
            for (final ReceivingLine line in receipt.lines)
              <String, Object?>{
                'productId': line.productId,
                'variantId': ?line.variantId,
                'quantity': line.quantity,
                'unitCost': ?line.unitCost,
                'note': ?note,
              },
          ],
        });
      });

  @override
  Future<Result<StockMovement>> adjust(StockAdjustment adjustment) =>
      guardApi(() async {
        final List<StockMovement> movements = await _record(<String, Object?>{
          'kind': 'adjustment',
          'lines': <Json>[
            <String, Object?>{
              'productId': adjustment.productId,
              'variantId': ?adjustment.variantId,
              if (adjustment.mode == AdjustmentMode.count)
                'countedQuantity': adjustment.quantity
              else
                'delta': adjustment.deltaFrom(0),
              'reason': adjustment.reason?.name,
              'note': ?adjustment.note,
            },
          ],
        });
        return movements.single;
      });

  /// One batch; its id makes a retry safe.
  Future<List<StockMovement>> _record(Json body) async {
    final String id = ApiClient.newId();
    final Object? data = await _client.post(
      '/stock-movements',
      body: <String, Object?>{'id': id, ...body},
      idempotencyKey: id,
    );
    return <StockMovement>[
      for (final Json item in jsonList(data)) _movement(item),
    ];
  }

  @override
  Future<Result<List<StockMovement>>> getMovements(StockMovementQuery query) =>
      guardApi(() async => (await _page(query, null)).items);

  @override
  Future<Result<StockMovementPage>> getMovementPage(
    StockMovementQuery query, {
    String? cursor,
  }) => guardApi(() => _page(query, cursor));

  Future<StockMovementPage> _page(
    StockMovementQuery query,
    String? cursor,
  ) async {
    final Json data = await _client.get(
      '/stock-movements',
      query: <String, Object?>{
        'productId': query.productId,
        'variantId': query.variantId,
        'types': query.types
            ?.map((StockMovementType type) => type.name)
            .join(','),
        'from': query.from?.toUtc().toIso8601String(),
        'cursor': cursor,
        'limit': query.limit ?? pageSize,
      },
    ) as Json;
    return StockMovementPage(
      items: <StockMovement>[
        for (final Json item in data.list('items')) _movement(item),
      ],
      nextCursor: data.strOrNull('nextCursor'),
    );
  }

  static StockMovement _movement(Json json) => StockMovement(
    id: json.str('id'),
    productId: json.str('productId'),
    productName: json.str('productName'),
    variantId: json.strOrNull('variantId'),
    variantLabel: json.strOrNull('variantLabel'),
    delta: json.integer('delta'),
    stockAfter: json.integer('stockAfter'),
    type: StockMovementType.values.byName(json.str('type')),
    reason: switch (json.strOrNull('reason')) {
      null => null,
      final String reason =>
        AdjustmentReason.values.asNameMap()[reason] ?? AdjustmentReason.other,
    },
    note: json.strOrNull('note'),
    unitCost: json.numberOrNull('unitCost'),
    saleId: json.strOrNull('saleId'),
    userName: json.str('userName'),
    createdAt: json.date('createdAt'),
  );
}
