import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/transfers/data/api/remote_transfer_repository.dart';
import 'package:cumavi_pos_mobile/features/transfers/domain/entities/stock_transfer.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

final class _Session extends Fake implements SessionRepository {
  @override
  BranchRef? get activeBranch =>
      const BranchRef(id: 'c1', name: 'Central', code: 'C1');
}

/// A `TransferDto` like the backend's.
Map<String, Object?> transferDto({String status = 'sent'}) => <String, Object?>{
  'id': 't1',
  'number': 7,
  'displayNumber': 'TR-0007',
  'status': status,
  'fromBranch': <String, Object?>{'id': 'c1', 'name': 'Central'},
  'toBranch': <String, Object?>{'id': 'c2', 'name': 'Norte'},
  'note': null,
  'lines': <Object?>[
    <String, Object?>{
      'productId': 'p1',
      'variantId': 'v-default',
      'productName': 'Gorra',
      'variantLabel': null,
      'quantitySent': 4,
      'quantityReceived': status == 'received' ? 3 : null,
      'shortage': status == 'received' ? 1 : 0,
    },
  ],
  'createdAt': '2026-10-01T12:00:00.000Z',
  'sentAt': '2026-10-01T12:05:00.000Z',
  'receivedAt': status == 'received' ? '2026-10-02T09:00:00.000Z' : null,
};

String _route(RequestOptions request) =>
    '${request.method} ${request.uri.path.replaceFirst('/v1', '')}';

void main() {
  Future<(RemoteTransferRepository, FakeAdapter)> repositoryWith(
    Object? Function(String route) data,
  ) async {
    final FakeAdapter adapter = FakeAdapter(
      (RequestOptions request) => ok(data(_route(request))),
    );
    return (
      RemoteTransferRepository(
        client: await fakeClient(adapter),
        session: _Session(),
      ),
      adapter,
    );
  }

  test('creates with its own id to retry safely', () async {
    final (RemoteTransferRepository repository, FakeAdapter adapter) =
        await repositoryWith((_) => transferDto(status: 'draft'));

    final StockTransfer transfer = (await repository.create(
      const TransferDraft(
        toBranchId: 'c2',
        note: 'Reposición',
        lines: <TransferDraftLine>[
          TransferDraftLine(productId: 'p1', quantity: 4),
          TransferDraftLine(productId: 'p2', variantId: 'v-40', quantity: 1),
        ],
      ),
    )).valueOrNull!;

    expect(transfer.status, TransferStatus.draft);
    final RequestOptions request = adapter.requests.single;
    expect(_route(request), 'POST /stock-transfers');
    final Map<String, Object?> body = request.data as Map<String, Object?>;
    expect(request.headers['Idempotency-Key'], body['id']);
    expect(body['toBranchId'], 'c2');
    expect(body['note'], 'Reposición');
    expect(body['lines'], <Object?>[
      <String, Object?>{'productId': 'p1', 'quantity': 4},
      <String, Object?>{'productId': 'p2', 'variantId': 'v-40', 'quantity': 1},
    ]);
  });

  test('receives naming the lines that did not arrive complete', () async {
    final (RemoteTransferRepository repository, FakeAdapter adapter) =
        await repositoryWith((_) => transferDto(status: 'received'));

    final StockTransfer transfer = (await repository.receive(
      't1',
      lines: const <TransferLineReceipt>[
        TransferLineReceipt(
          productId: 'p1',
          variantId: 'v-default',
          quantityReceived: 3,
        ),
      ],
    )).valueOrNull!;

    expect(transfer.lines.single.shortage, 1);
    expect(transfer.receivedAt, isNotNull);
    final RequestOptions request = adapter.requests.single;
    expect(_route(request), 'POST /stock-transfers/t1/receive');
    expect(request.data, <String, Object?>{
      'lines': <Object?>[
        <String, Object?>{'variantId': 'v-default', 'quantityReceived': 3},
      ],
    });
  });

  test('lists by direction and sends or cancels by id', () async {
    final (
      RemoteTransferRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (String route) => route == 'GET /stock-transfers'
          ? <Object?>[transferDto()]
          : transferDto(status: 'cancelled'),
    );

    final List<StockTransfer> incoming = (await repository.getTransfers(
      direction: TransferDirection.incoming,
    )).valueOrNull!;
    await repository.send('t1');
    await repository.cancel('t1');

    expect(incoming.single.displayNumber, 'TR-0007');
    expect(adapter.requests.first.uri.queryParameters, <String, String>{
      'direction': 'in',
    });
    expect(adapter.requests.skip(1).map(_route), <String>[
      'POST /stock-transfers/t1/send',
      'POST /stock-transfers/t1/cancel',
    ]);
  });

  test('destinations are the other active branches', () async {
    final (RemoteTransferRepository repository, _) = await repositoryWith(
      (_) => <Object?>[
        <String, Object?>{'id': 'c1', 'name': 'Central', 'isActive': true},
        <String, Object?>{'id': 'c2', 'name': 'Norte', 'isActive': true},
        <String, Object?>{'id': 'c3', 'name': 'Sur', 'isActive': false},
      ],
    );

    expect(
      (await repository.getDestinations()).valueOrNull,
      const <TransferBranch>[TransferBranch(id: 'c2', name: 'Norte')],
    );
  });
}
