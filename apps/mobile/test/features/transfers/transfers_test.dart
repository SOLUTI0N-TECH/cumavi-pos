import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/datasources/in_memory_product_data_source.dart';
import 'package:cumavi_pos_mobile/features/catalog/data/repositories/product_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/entities/product.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/repositories/product_repository.dart';
import 'package:cumavi_pos_mobile/features/catalog/domain/usecases/get_products.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/datasources/in_memory_inventory_data_source.dart';
import 'package:cumavi_pos_mobile/features/inventory/data/repositories/inventory_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/inventory/domain/entities/stock_movement.dart';
import 'package:cumavi_pos_mobile/features/inventory/domain/repositories/inventory_repository.dart';
import 'package:cumavi_pos_mobile/features/transfers/data/repositories/in_memory_transfer_repository.dart';
import 'package:cumavi_pos_mobile/features/transfers/domain/entities/stock_transfer.dart';
import 'package:cumavi_pos_mobile/features/transfers/domain/repositories/transfer_repository.dart';
import 'package:cumavi_pos_mobile/features/transfers/domain/usecases/transfer_usecases.dart';
import 'package:cumavi_pos_mobile/features/transfers/presentation/cubit/transfer_form_cubit.dart';
import 'package:flutter_test/flutter_test.dart';

/// Transfers of the demo, sent and received from Sopocachi (`branch-1`).
void main() {
  late ProductRepository products;
  late InventoryRepository inventory;
  late TransferRepository transfers;

  setUp(() {
    final InMemoryProductDataSource catalog = InMemoryProductDataSource(
      latency: Duration.zero,
    );
    products = ProductRepositoryImpl(catalog);
    inventory = InventoryRepositoryImpl(
      dataSource: InMemoryInventoryDataSource(
        products: catalog,
        latency: Duration.zero,
      ),
      sessionRepository: InMemorySessionStore(),
    );
    transfers = InMemoryTransferRepository(
      session: InMemorySessionStore(),
      products: products,
      inventory: inventory,
      latency: Duration.zero,
    );
  });

  Future<Product> product(String id) async =>
      (await products.getProductById(id)).valueOrNull!;

  Future<StockTransfer> created(List<TransferDraftLine> lines) async =>
      (await CreateTransfer(transfers)(
        TransferDraft(toBranchId: 'branch-2', lines: lines, note: '  '),
      )).valueOrNull!;

  FailureCode? codeOf(Result<Object?> result) => result.failureOrNull?.code;

  test('lists what comes to the branch and what it sent', () async {
    final List<StockTransfer> incoming = (await GetTransfers(transfers)(
      TransferDirection.incoming,
    )).valueOrNull!;
    final List<StockTransfer> outgoing = (await GetTransfers(transfers)(
      TransferDirection.outgoing,
    )).valueOrNull!;

    expect(incoming.single.displayNumber, 'TR-0002');
    expect(incoming.single.status, TransferStatus.sent);
    expect(incoming.single.fromBranch.name, 'Miraflores');
    expect(outgoing.single.status, TransferStatus.received);
    expect(
      (await GetTransferDestinations(transfers)(const NoParams())).valueOrNull,
      const <TransferBranch>[
        TransferBranch(id: 'branch-2', name: 'Miraflores'),
      ],
    );
  });

  test('a transfer needs a destination and whole units', () async {
    final CreateTransfer create = CreateTransfer(transfers);
    const TransferDraftLine line = TransferDraftLine(
      productId: 'p-008',
      quantity: 1,
    );

    expect(
      codeOf(
        await create(
          const TransferDraft(
            toBranchId: null,
            lines: <TransferDraftLine>[line],
          ),
        ),
      ),
      FailureCode.transferDestinationRequired,
    );
    expect(
      codeOf(
        await create(
          const TransferDraft(
            toBranchId: 'branch-2',
            lines: <TransferDraftLine>[],
          ),
        ),
      ),
      FailureCode.emptyTransfer,
    );
    expect(
      codeOf(
        await create(
          const TransferDraft(
            toBranchId: 'branch-1',
            lines: <TransferDraftLine>[line],
          ),
        ),
      ),
      FailureCode.transferSameBranch,
    );
  });

  test('sending takes the units out of the origin', () async {
    final int before = (await product('p-008')).stockQuantity;
    final StockTransfer draft = await created(const <TransferDraftLine>[
      TransferDraftLine(productId: 'p-008', quantity: 3),
    ]);
    expect(draft.status, TransferStatus.draft);
    expect(draft.note, isNull);
    expect(draft.lines.single.productName, 'Gorra trucker blanca');
    expect((await product('p-008')).stockQuantity, before);

    final StockTransfer sent = (await SendTransfer(transfers)(draft.id))
        .valueOrNull!;

    expect(sent.status, TransferStatus.sent);
    expect(sent.sentAt, isNotNull);
    expect((await product('p-008')).stockQuantity, before - 3);
    final StockMovement movement = (await inventory.getMovements(
      const StockMovementQuery(
        productId: 'p-008',
        types: <StockMovementType>{StockMovementType.transferOut},
      ),
    )).valueOrNull!.single;
    expect(movement.delta, -3);
    expect(movement.note, sent.displayNumber);
  });

  test('a transfer without the stock stays a draft', () async {
    final int stock = (await product('p-008')).stockQuantity;
    final StockTransfer draft = await created(<TransferDraftLine>[
      TransferDraftLine(productId: 'p-008', quantity: stock + 1),
    ]);

    final Result<StockTransfer> result = await SendTransfer(transfers)(
      draft.id,
    );

    expect(codeOf(result), FailureCode.insufficientStock);
    expect(
      (await GetTransfer(transfers)(draft.id)).valueOrNull!.status,
      TransferStatus.draft,
    );
    expect((await product('p-008')).stockQuantity, stock);
  });

  test('receiving puts what arrived and keeps the shortage', () async {
    final StockTransfer incoming = (await transfers.getTransfer(
      'transfer-seed-2',
    )).valueOrNull!;
    final int cap = (await product('p-008')).stockQuantity;
    final int shirt = (await product('p-011'))
        .variantById('negra/m')!
        .stockQuantity;
    final ReceiveTransfer receive = ReceiveTransfer(transfers);

    expect(
      codeOf(await receive((transfer: incoming, received: <int>[5, 2]))),
      FailureCode.invalidStockQuantity,
    );

    final StockTransfer received = (await receive((
      transfer: incoming,
      received: <int>[3, 2],
    ))).valueOrNull!;

    expect(received.status, TransferStatus.received);
    expect(received.lines.first.quantityReceived, 3);
    expect(received.lines.first.shortage, 1);
    expect(received.totalShortage, 1);
    expect((await product('p-008')).stockQuantity, cap + 3);
    expect(
      (await product('p-011')).variantById('negra/m')!.stockQuantity,
      shirt + 2,
    );
    expect(
      codeOf(await receive((transfer: received, received: <int>[4, 2]))),
      FailureCode.invalidTransferTransition,
    );
  });

  test('only a draft can be cancelled, and it moves nothing', () async {
    final int stock = (await product('p-008')).stockQuantity;
    final StockTransfer draft = await created(const <TransferDraftLine>[
      TransferDraftLine(productId: 'p-008', quantity: 1),
    ]);

    final StockTransfer cancelled = (await CancelTransfer(transfers)(draft.id))
        .valueOrNull!;

    expect(cancelled.status, TransferStatus.cancelled);
    expect((await product('p-008')).stockQuantity, stock);
    expect(
      codeOf(await CancelTransfer(transfers)('transfer-seed-2')),
      FailureCode.invalidTransferTransition,
    );
  });

  test('the form picks the only destination, merges lines and sends', () async {
    final TransferFormCubit cubit = TransferFormCubit(
      getDestinations: GetTransferDestinations(transfers),
      getProductPage: GetProductPage(products),
      createTransfer: CreateTransfer(transfers),
      sendTransfer: SendTransfer(transfers),
    );
    await cubit.load();
    expect(cubit.state.toBranchId, 'branch-2');

    final Product cap = (await cubit.searchProducts('gorra')).first;
    cubit
      ..addLine(cap)
      ..addLine(cap);
    expect(cubit.state.lines.single.quantity, 2);
    expect(cubit.state.totalUnits, 2);

    await cubit.submit(send: true);

    expect(cubit.state.status, TransferFormStatus.saved);
    expect(cubit.state.saved?.status, TransferStatus.sent);
    expect(cubit.state.saved?.toBranch.name, 'Miraflores');
    await cubit.close();
  });
}
