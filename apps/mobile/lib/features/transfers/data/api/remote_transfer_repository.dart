import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/network/json.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../domain/entities/stock_transfer.dart';
import '../../domain/repositories/transfer_repository.dart';

/// [TransferRepository] against `/v1/stock-transfers`, from the active
/// branch (`x-branch-id`): creating and sending happen at the origin,
/// receiving at the destination.
final class RemoteTransferRepository implements TransferRepository {
  RemoteTransferRepository({
    required ApiClient client,
    required SessionRepository session,
  }) : _client = client,
       _session = session;

  final ApiClient _client;
  final SessionRepository _session;

  @override
  Future<Result<List<StockTransfer>>> getTransfers({
    TransferDirection? direction,
  }) => guardApi(() async {
    final Object? data = await _client.get(
      '/stock-transfers',
      query: <String, Object?>{
        'direction': switch (direction) {
          TransferDirection.incoming => 'in',
          TransferDirection.outgoing => 'out',
          null => null,
        },
      },
    );
    return <StockTransfer>[
      for (final Json item in jsonList(data)) transfer(item),
    ];
  });

  @override
  Future<Result<StockTransfer>> getTransfer(String id) => guardApi(
    () async => transfer(await _client.get('/stock-transfers/$id') as Json),
  );

  @override
  Future<Result<StockTransfer>> create(TransferDraft draft) =>
      guardApi(() async {
        final String id = ApiClient.newId();
        final Json data = await _client.post(
          '/stock-transfers',
          body: <String, Object?>{
            'id': id,
            'toBranchId': draft.toBranchId,
            'note': ?draft.note,
            'lines': <Json>[
              for (final TransferDraftLine line in draft.lines)
                <String, Object?>{
                  'productId': line.productId,
                  'variantId': ?line.variantId,
                  'quantity': line.quantity,
                },
            ],
          },
          idempotencyKey: id,
        ) as Json;
        return transfer(data);
      });

  @override
  Future<Result<StockTransfer>> send(String id) => _action(id, 'send');

  @override
  Future<Result<StockTransfer>> receive(
    String id, {
    List<TransferLineReceipt> lines = const <TransferLineReceipt>[],
  }) => _action(id, 'receive', <String, Object?>{
    // The server names every line by its variant (also simple products).
    'lines': <Json>[
      for (final TransferLineReceipt line in lines)
        <String, Object?>{
          'variantId': line.variantId,
          'quantityReceived': line.quantityReceived,
        },
    ],
  });

  @override
  Future<Result<StockTransfer>> cancel(String id) => _action(id, 'cancel');

  Future<Result<StockTransfer>> _action(
    String id,
    String action, [
    Json? body,
  ]) => guardApi(() async {
    final Json data =
        await _client.post('/stock-transfers/$id/$action', body: body) as Json;
    return transfer(data);
  });

  @override
  Future<Result<List<TransferBranch>>> getDestinations() => guardApi(() async {
    final String? activeId = _session.activeBranch?.id;
    final Object? data = await _client.get('/branches');
    return <TransferBranch>[
      for (final Json branch in jsonList(data))
        if (branch.flag('isActive') && branch.str('id') != activeId)
          TransferBranch(id: branch.str('id'), name: branch.str('name')),
    ];
  });

  /// `TransferDto` → [StockTransfer].
  static StockTransfer transfer(Json json) => StockTransfer(
    id: json.str('id'),
    number: json.integer('number'),
    displayNumber: json.str('displayNumber'),
    status: TransferStatus.values.byName(json.str('status')),
    fromBranch: _branch(json.obj('fromBranch')),
    toBranch: _branch(json.obj('toBranch')),
    note: json.strOrNull('note'),
    lines: <StockTransferLine>[
      for (final Json line in json.list('lines'))
        StockTransferLine(
          productId: line.str('productId'),
          variantId: line.strOrNull('variantId'),
          productName: line.str('productName'),
          variantLabel: line.strOrNull('variantLabel'),
          quantitySent: line.integer('quantitySent'),
          quantityReceived: line.integerOrNull('quantityReceived'),
          shortage: line.integerOrNull('shortage') ?? 0,
        ),
    ],
    createdAt: json.date('createdAt'),
    sentAt: json.dateOrNull('sentAt'),
    receivedAt: json.dateOrNull('receivedAt'),
  );

  static TransferBranch _branch(Json json) =>
      TransferBranch(id: json.str('id'), name: json.str('name'));
}
