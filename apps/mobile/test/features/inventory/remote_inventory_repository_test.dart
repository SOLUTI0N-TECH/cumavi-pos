import 'package:cumavi_pos_mobile/features/inventory/data/api/remote_inventory_repository.dart';
import 'package:cumavi_pos_mobile/features/inventory/domain/entities/stock_movement.dart';
import 'package:cumavi_pos_mobile/features/inventory/domain/entities/stock_operations.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

/// A `StockMovementDto` like the backend's.
Map<String, Object?> movementDto({
  String type = 'purchase',
  int delta = 5,
  String? reason,
}) => <String, Object?>{
  'id': 'm1',
  'branchId': 'c1',
  'productId': 'p1',
  'productName': 'Zapatilla urbana',
  'variantId': 'v-40',
  'variantLabel': '40',
  'delta': delta,
  'stockAfter': 9,
  'type': type,
  'reason': reason,
  'note': 'Importadora Andina',
  'unitCost': 140,
  'batchId': 'b1',
  'sourceType': 'batch',
  'sourceId': 'b1',
  'saleId': null,
  'userName': 'Ana Choque',
  'createdAt': '2026-10-01T12:00:00.000Z',
};

void main() {
  Future<(RemoteInventoryRepository, FakeAdapter)> repositoryWith(
    Object? data,
  ) async {
    final FakeAdapter adapter = FakeAdapter((_) => ok(data, status: 201));
    return (
      RemoteInventoryRepository(client: await fakeClient(adapter)),
      adapter,
    );
  }

  test('receives a batch with its supplier and an id to retry', () async {
    final (RemoteInventoryRepository repository, FakeAdapter adapter) =
        await repositoryWith(<Object?>[movementDto()]);

    final List<StockMovement> movements = (await repository.receive(
      const GoodsReceipt(
        supplierName: 'Importadora Andina',
        note: 'Factura 120',
        lines: <ReceivingLine>[
          ReceivingLine(
            productId: 'p1',
            variantId: 'v-40',
            quantity: 5,
            unitCost: 140,
          ),
          ReceivingLine(productId: 'p2', quantity: 2),
        ],
      ),
    )).valueOrNull!;

    expect(movements.single.unitCost, 140);
    final RequestOptions request = adapter.requests.single;
    expect(request.uri.path, '/v1/stock-movements');
    final Map<String, Object?> body = request.data as Map<String, Object?>;
    expect(request.headers['Idempotency-Key'], body['id']);
    expect(body['kind'], 'receipt');
    expect(body['supplierName'], 'Importadora Andina');
    expect(body['lines'], <Object?>[
      <String, Object?>{
        'productId': 'p1',
        'variantId': 'v-40',
        'quantity': 5,
        'unitCost': 140.0,
        'note': 'Importadora Andina · Factura 120',
      },
      <String, Object?>{
        'productId': 'p2',
        'quantity': 2,
        'note': 'Importadora Andina · Factura 120',
      },
    ]);
  });

  test('a count goes as the counted units: the server works out the '
      'difference', () async {
    final (
      RemoteInventoryRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(<Object?>[
      movementDto(type: 'adjustment', delta: -2, reason: 'count'),
    ]);

    final StockMovement movement = (await repository.adjust(
      const StockAdjustment(
        productId: 'p1',
        variantId: 'v-40',
        mode: AdjustmentMode.count,
        quantity: 7,
        reason: AdjustmentReason.count,
      ),
    )).valueOrNull!;

    expect(movement.type, StockMovementType.adjustment);
    expect(movement.reason, AdjustmentReason.count);
    final Map<String, Object?> body =
        adapter.requests.single.data as Map<String, Object?>;
    expect(body['kind'], 'adjustment');
    expect(body['lines'], <Object?>[
      <String, Object?>{
        'productId': 'p1',
        'variantId': 'v-40',
        'countedQuantity': 7,
        'reason': 'count',
      },
    ]);
  });

  test('taking units out sends a negative delta', () async {
    final (
      RemoteInventoryRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(<Object?>[
      movementDto(type: 'adjustment', delta: -3, reason: 'damage'),
    ]);

    await repository.adjust(
      const StockAdjustment(
        productId: 'p1',
        mode: AdjustmentMode.remove,
        quantity: 3,
        reason: AdjustmentReason.damage,
        note: 'Mojados',
      ),
    );

    final Map<String, Object?> body =
        adapter.requests.single.data as Map<String, Object?>;
    expect(body['lines'], <Object?>[
      <String, Object?>{
        'productId': 'p1',
        'delta': -3,
        'reason': 'damage',
        'note': 'Mojados',
      },
    ]);
  });

  test('pages the history with its cursor and filters', () async {
    final FakeAdapter adapter = FakeAdapter(
      (_) => ok(<String, Object?>{
        'items': <Object?>[
          movementDto(type: 'transferIn'),
          movementDto(type: 'adjustment', reason: 'variantRemoved'),
        ],
        'nextCursor': 'next-1',
      }),
    );
    final RemoteInventoryRepository repository = RemoteInventoryRepository(
      client: await fakeClient(adapter),
    );

    final StockMovementPage page = (await repository.getMovementPage(
      StockMovementQuery(
        productId: 'p1',
        types: const <StockMovementType>{
          StockMovementType.transferOut,
          StockMovementType.transferIn,
        },
        from: DateTime.utc(2026, 10),
      ),
      cursor: 'abc',
    )).valueOrNull!;

    expect(page.items.first.type, StockMovementType.transferIn);
    expect(page.items.last.reason, AdjustmentReason.other);
    expect(page.hasMore, isTrue);
    expect(adapter.requests.single.uri.queryParameters, <String, String>{
      'productId': 'p1',
      'types': 'transferOut,transferIn',
      'from': '2026-10-01T00:00:00.000Z',
      'cursor': 'abc',
      'limit': '50',
    });
  });
}
