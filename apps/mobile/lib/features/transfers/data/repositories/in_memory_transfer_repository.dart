import '../../../../core/error/exceptions.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/entities/membership.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../../catalog/data/datasources/catalog_seed_data.dart';
import '../../../catalog/domain/entities/product.dart';
import '../../../catalog/domain/entities/product_variant.dart';
import '../../../catalog/domain/repositories/product_repository.dart';
import '../../../inventory/domain/entities/stock_movement.dart';
import '../../../inventory/domain/repositories/inventory_repository.dart';
import '../../domain/entities/stock_transfer.dart';
import '../../domain/repositories/transfer_repository.dart';

/// Demo transfers between the two branches of the demo business, kept in
/// memory. The demo has a single stock, so sending records `transferOut`
/// movements and receiving `transferIn` ones on it.
final class InMemoryTransferRepository implements TransferRepository {
  InMemoryTransferRepository({
    required SessionRepository session,
    required ProductRepository products,
    required InventoryRepository inventory,
    Duration? latency,
    DateTime Function()? clock,
  }) : _session = session,
       _products = products,
       _inventory = inventory,
       _latency = latency ?? const Duration(milliseconds: 260),
       _clock = clock ?? DateTime.now {
    _transfers.addAll(_seed(_clock()));
  }

  final SessionRepository _session;
  final ProductRepository _products;
  final InventoryRepository _inventory;
  final Duration _latency;
  final DateTime Function() _clock;
  final List<StockTransfer> _transfers = <StockTransfer>[];
  int _sequence = 0;

  TransferBranch get _active {
    final BranchRef? branch =
        _session.activeBranch ?? _session.activeMembership?.branches.first;
    return branch == null
        ? const TransferBranch(id: 'branch-1', name: 'Sopocachi')
        : TransferBranch(id: branch.id, name: branch.name);
  }

  @override
  Future<Result<List<StockTransfer>>> getTransfers({
    TransferDirection? direction,
  }) async {
    await Future<void>.delayed(_latency);
    final String branchId = _active.id;
    return Success<List<StockTransfer>>(<StockTransfer>[
      for (final StockTransfer transfer in _transfers.reversed)
        if (switch (direction) {
          TransferDirection.incoming => transfer.toBranch.id == branchId,
          TransferDirection.outgoing => transfer.fromBranch.id == branchId,
          null =>
            transfer.toBranch.id == branchId ||
                transfer.fromBranch.id == branchId,
        })
          transfer,
    ]);
  }

  @override
  Future<Result<StockTransfer>> getTransfer(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    return _find(id);
  });

  @override
  Future<Result<StockTransfer>> create(TransferDraft draft) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final TransferBranch from = _active;
        if (draft.toBranchId == from.id) {
          throw const DataSourceException(FailureCode.transferSameBranch);
        }
        final TransferBranch to = (await _destinations()).firstWhere(
          (TransferBranch branch) => branch.id == draft.toBranchId,
          orElse: () =>
              throw const DataSourceException(FailureCode.branchNotFound),
        );
        final List<StockTransferLine> lines = <StockTransferLine>[];
        for (final TransferDraftLine line in draft.lines) {
          final Result<Product> found = await _products.getProductById(
            line.productId,
          );
          final Product product = switch (found) {
            Success<Product>(:final Product value) => value,
            Failed<Product>() => throw const DataSourceException(
              FailureCode.productNotFound,
            ),
          };
          final String? variantId = line.variantId;
          final ProductVariant? variant = variantId == null
              ? null
              : product.variantById(variantId);
          if (variantId != null && variant == null) {
            throw const DataSourceException(FailureCode.variantNotFound);
          }
          lines.add(
            StockTransferLine(
              productId: product.id,
              variantId: variant?.id,
              productName: product.name,
              variantLabel: variant?.label,
              quantitySent: line.quantity,
            ),
          );
        }
        final int number = _transfers.length + 1;
        final StockTransfer transfer = StockTransfer(
          id: 'transfer-${++_sequence}-${_clock().microsecondsSinceEpoch}',
          number: number,
          displayNumber: _displayNumber(number),
          status: TransferStatus.draft,
          fromBranch: from,
          toBranch: to,
          note: draft.note,
          lines: lines,
          createdAt: _clock(),
        );
        _transfers.add(transfer);
        return transfer;
      });

  @override
  Future<Result<StockTransfer>> send(String id) => guardApi(() async {
    final StockTransfer transfer = _find(id);
    _expect(transfer, TransferStatus.draft);
    _expectAt(transfer.fromBranch);
    await _move(<StockMovementDraft>[
      for (final StockTransferLine line in transfer.lines)
        StockMovementDraft(
          productId: line.productId,
          variantId: line.variantId,
          delta: -line.quantitySent,
          type: StockMovementType.transferOut,
          note: transfer.displayNumber,
        ),
    ]);
    return _replace(
      transfer,
      status: TransferStatus.sent,
      sentAt: _clock(),
      lines: transfer.lines,
    );
  });

  @override
  Future<Result<StockTransfer>> receive(
    String id, {
    List<TransferLineReceipt> lines = const <TransferLineReceipt>[],
  }) => guardApi(() async {
    final StockTransfer transfer = _find(id);
    _expect(transfer, TransferStatus.sent);
    _expectAt(transfer.toBranch);
    final List<StockTransferLine> received = <StockTransferLine>[
      for (final StockTransferLine line in transfer.lines)
        _arrived(line, _receivedOf(line, lines)),
    ];
    await _move(<StockMovementDraft>[
      for (final StockTransferLine line in received)
        if (line.quantityReceived! > 0)
          StockMovementDraft(
            productId: line.productId,
            variantId: line.variantId,
            delta: line.quantityReceived!,
            type: StockMovementType.transferIn,
            note: transfer.displayNumber,
          ),
    ]);
    return _replace(
      transfer,
      status: TransferStatus.received,
      sentAt: transfer.sentAt,
      receivedAt: _clock(),
      lines: received,
    );
  });

  @override
  Future<Result<StockTransfer>> cancel(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final StockTransfer transfer = _find(id);
    _expect(transfer, TransferStatus.draft);
    return _replace(
      transfer,
      status: TransferStatus.cancelled,
      lines: transfer.lines,
    );
  });

  @override
  Future<Result<List<TransferBranch>>> getDestinations() =>
      guardApi(_destinations);

  Future<List<TransferBranch>> _destinations() async {
    await Future<void>.delayed(_latency);
    final String activeId = _active.id;
    return <TransferBranch>[
      for (final BranchRef branch
          in _session.activeMembership?.branches ?? const <BranchRef>[])
        if (branch.id != activeId)
          TransferBranch(id: branch.id, name: branch.name),
    ];
  }

  StockTransfer _find(String id) => _transfers.firstWhere(
    (StockTransfer transfer) => transfer.id == id,
    orElse: () => throw const DataSourceException(FailureCode.transferNotFound),
  );

  static void _expect(StockTransfer transfer, TransferStatus status) {
    if (transfer.status != status) {
      throw const DataSourceException(FailureCode.invalidTransferTransition);
    }
  }

  /// Sending happens at the origin and receiving at the destination.
  void _expectAt(TransferBranch branch) {
    if (branch.id != _active.id) {
      throw const DataSourceException(FailureCode.branchForbidden);
    }
  }

  Future<void> _move(List<StockMovementDraft> drafts) async {
    final Result<List<StockMovement>> moved = await _inventory.recordMovements(
      drafts,
    );
    if (moved case Failed<List<StockMovement>>(:final Failure failure)) {
      throw DataSourceException(failure.code, detail: failure.detail);
    }
  }

  static int _receivedOf(
    StockTransferLine line,
    List<TransferLineReceipt> receipts,
  ) =>
      receipts
          .where(
            (TransferLineReceipt receipt) =>
                receipt.productId == line.productId &&
                receipt.variantId == line.variantId,
          )
          .firstOrNull
          ?.quantityReceived ??
      line.quantitySent;

  static StockTransferLine _arrived(StockTransferLine line, int received) =>
      StockTransferLine(
        productId: line.productId,
        variantId: line.variantId,
        productName: line.productName,
        variantLabel: line.variantLabel,
        quantitySent: line.quantitySent,
        quantityReceived: received,
        shortage: line.quantitySent - received,
      );

  StockTransfer _replace(
    StockTransfer transfer, {
    required TransferStatus status,
    required List<StockTransferLine> lines,
    DateTime? sentAt,
    DateTime? receivedAt,
  }) {
    final StockTransfer updated = StockTransfer(
      id: transfer.id,
      number: transfer.number,
      displayNumber: transfer.displayNumber,
      status: status,
      fromBranch: transfer.fromBranch,
      toBranch: transfer.toBranch,
      note: transfer.note,
      lines: lines,
      createdAt: transfer.createdAt,
      sentAt: sentAt,
      receivedAt: receivedAt,
    );
    _transfers[_transfers.indexOf(transfer)] = updated;
    return updated;
  }

  static String _displayNumber(int number) =>
      'TR-${number.toString().padLeft(4, '0')}';

  /// One received from Sopocachi to Miraflores days ago and one on its way
  /// from Miraflores to Sopocachi.
  static List<StockTransfer> _seed(DateTime now) {
    const TransferBranch sopocachi = TransferBranch(
      id: 'branch-1',
      name: 'Sopocachi',
    );
    const TransferBranch miraflores = TransferBranch(
      id: 'branch-2',
      name: 'Miraflores',
    );
    final Map<String, Product> products = <String, Product>{
      for (final Product product in CatalogSeedData.products())
        product.id: product,
    };
    StockTransferLine line(
      String productId,
      int quantity, {
      String? variantId,
      int? received,
    }) {
      final Product product = products[productId]!;
      final ProductVariant? variant = variantId == null
          ? null
          : product.variantById(variantId);
      return StockTransferLine(
        productId: productId,
        variantId: variant?.id,
        productName: product.name,
        variantLabel: variant?.label,
        quantitySent: quantity,
        quantityReceived: received,
        shortage: received == null ? 0 : quantity - received,
      );
    }

    final DateTime twoDaysAgo = now.subtract(const Duration(days: 2));
    final DateTime earlier = now.subtract(const Duration(hours: 3));
    return <StockTransfer>[
      StockTransfer(
        id: 'transfer-seed-1',
        number: 1,
        displayNumber: _displayNumber(1),
        status: TransferStatus.received,
        fromBranch: sopocachi,
        toBranch: miraflores,
        lines: <StockTransferLine>[line('p-014', 2, received: 2)],
        createdAt: twoDaysAgo,
        sentAt: twoDaysAgo,
        receivedAt: twoDaysAgo.add(const Duration(hours: 5)),
      ),
      StockTransfer(
        id: 'transfer-seed-2',
        number: 2,
        displayNumber: _displayNumber(2),
        status: TransferStatus.sent,
        fromBranch: miraflores,
        toBranch: sopocachi,
        note: 'Reposición para el fin de semana',
        lines: <StockTransferLine>[
          line('p-008', 4),
          line('p-011', 2, variantId: 'negra/m'),
        ],
        createdAt: earlier,
        sentAt: earlier,
      ),
    ];
  }
}
