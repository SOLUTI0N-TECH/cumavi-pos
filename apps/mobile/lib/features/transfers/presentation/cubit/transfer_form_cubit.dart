import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../../catalog/domain/entities/product.dart';
import '../../../catalog/domain/entities/product_variant.dart';
import '../../../catalog/domain/repositories/product_repository.dart';
import '../../../catalog/domain/usecases/get_products.dart';
import '../../domain/entities/stock_transfer.dart';
import '../../domain/usecases/transfer_usecases.dart';

/// A product (or variant) being sent, with its units.
final class TransferFormLine extends Equatable {
  const TransferFormLine({
    required this.product,
    required this.quantity,
    this.variant,
  });

  final Product product;
  final ProductVariant? variant;
  final int quantity;

  /// Units in this branch: what can leave.
  int get available => variant?.stockQuantity ?? product.stockQuantity;

  bool isFor(Product product, ProductVariant? variant) =>
      this.product.id == product.id && this.variant?.id == variant?.id;

  TransferFormLine withQuantity(int quantity) =>
      TransferFormLine(product: product, variant: variant, quantity: quantity);

  @override
  List<Object?> get props => <Object?>[product, variant, quantity];
}

enum TransferFormStatus { loading, editing, saving, saved }

final class TransferFormState extends Equatable {
  const TransferFormState({
    this.status = TransferFormStatus.loading,
    this.destinations = const <TransferBranch>[],
    this.toBranchId,
    this.lines = const <TransferFormLine>[],
    this.note = '',
    this.saved,
    this.failure,
  });

  final TransferFormStatus status;
  final List<TransferBranch> destinations;
  final String? toBranchId;
  final List<TransferFormLine> lines;
  final String note;

  /// The transfer once created (and sent, when asked).
  final StockTransfer? saved;
  final Failure? failure;

  int get totalUnits =>
      lines.fold(0, (int sum, TransferFormLine line) => sum + line.quantity);

  bool get canSubmit =>
      status == TransferFormStatus.editing &&
      toBranchId != null &&
      lines.isNotEmpty;

  TransferFormState copyWith({
    TransferFormStatus? status,
    List<TransferBranch>? destinations,
    String? toBranchId,
    List<TransferFormLine>? lines,
    String? note,
    StockTransfer? saved,
    Failure? failure,
  }) => TransferFormState(
    status: status ?? this.status,
    destinations: destinations ?? this.destinations,
    toBranchId: toBranchId ?? this.toBranchId,
    lines: lines ?? this.lines,
    note: note ?? this.note,
    saved: saved ?? this.saved,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    destinations,
    toBranchId,
    lines,
    note,
    saved,
    failure,
  ];
}

/// "Nueva transferencia": a destination, the units to send and a note.
/// It can be saved as a draft or created and sent at once.
class TransferFormCubit extends Cubit<TransferFormState> {
  TransferFormCubit({
    required GetTransferDestinations getDestinations,
    required GetProductPage getProductPage,
    required CreateTransfer createTransfer,
    required SendTransfer sendTransfer,
  }) : _getDestinations = getDestinations,
       _getProductPage = getProductPage,
       _createTransfer = createTransfer,
       _sendTransfer = sendTransfer,
       super(const TransferFormState());

  final GetTransferDestinations _getDestinations;
  final GetProductPage _getProductPage;
  final CreateTransfer _createTransfer;
  final SendTransfer _sendTransfer;

  /// Loads the destinations; with only one it is chosen already.
  Future<void> load() async {
    final Result<List<TransferBranch>> result = await _getDestinations(
      const NoParams(),
    );
    final List<TransferBranch> destinations =
        result.valueOrNull ?? const <TransferBranch>[];
    emit(
      state.copyWith(
        status: TransferFormStatus.editing,
        destinations: destinations,
        toBranchId: destinations.length == 1 ? destinations.single.id : null,
        failure: result.failureOrNull,
      ),
    );
  }

  /// First page of the products matching [query], for the picker.
  Future<List<Product>> searchProducts(String query) async {
    final Result<ProductPage> result = await _getProductPage(
      ProductQuery(query: query),
    );
    return result.valueOrNull?.items ?? const <Product>[];
  }

  void destinationSelected(String branchId) =>
      emit(state.copyWith(toBranchId: branchId));

  /// Adds one unit of [product] (in [variant]); picking it again adds one
  /// more to its line.
  void addLine(Product product, {ProductVariant? variant}) {
    final int index = state.lines.indexWhere(
      (TransferFormLine line) => line.isFor(product, variant),
    );
    if (index != -1) {
      quantityChanged(index, state.lines[index].quantity + 1);
      return;
    }
    emit(
      state.copyWith(
        lines: <TransferFormLine>[
          ...state.lines,
          TransferFormLine(product: product, variant: variant, quantity: 1),
        ],
      ),
    );
  }

  void quantityChanged(int index, int quantity) {
    if (quantity < 1) return;
    emit(
      state.copyWith(
        lines: <TransferFormLine>[
          for (int i = 0; i < state.lines.length; i++)
            i == index ? state.lines[i].withQuantity(quantity) : state.lines[i],
        ],
      ),
    );
  }

  void removeLine(int index) => emit(
    state.copyWith(lines: <TransferFormLine>[...state.lines]..removeAt(index)),
  );

  void noteChanged(String note) => emit(state.copyWith(note: note));

  /// Creates the transfer and, with [send], sends it. If sending fails the
  /// draft stays saved, so the screen still opens it.
  Future<void> submit({required bool send}) async {
    if (!state.canSubmit) return;
    emit(state.copyWith(status: TransferFormStatus.saving));
    final Result<StockTransfer> created = await _createTransfer(
      TransferDraft(
        toBranchId: state.toBranchId,
        note: state.note,
        lines: <TransferDraftLine>[
          for (final TransferFormLine line in state.lines)
            TransferDraftLine(
              productId: line.product.id,
              variantId: line.variant?.id,
              quantity: line.quantity,
            ),
        ],
      ),
    );
    switch (created) {
      case Failed<StockTransfer>(:final failure):
        emit(
          state.copyWith(status: TransferFormStatus.editing, failure: failure),
        );
        return;
      case Success<StockTransfer>(:final StockTransfer value) when !send:
        emit(state.copyWith(status: TransferFormStatus.saved, saved: value));
        return;
      case Success<StockTransfer>(:final StockTransfer value):
        final Result<StockTransfer> sent = await _sendTransfer(value.id);
        emit(
          state.copyWith(
            status: TransferFormStatus.saved,
            saved: sent.valueOrNull ?? value,
            failure: sent.failureOrNull,
          ),
        );
    }
  }
}
