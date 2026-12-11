import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/utils/result.dart';
import '../../catalog/domain/entities/product.dart';
import '../../catalog/domain/entities/product_code_match.dart';
import '../../catalog/domain/entities/product_variant.dart';
import '../../catalog/domain/repositories/product_repository.dart';
import '../../catalog/domain/usecases/find_product_by_code.dart';
import '../../catalog/domain/usecases/get_products.dart';
import '../domain/purchase_orders.dart';

enum PurchaseFormStatus { loading, editing, saving, saved, failure }

final class PurchaseFormState extends Equatable {
  const PurchaseFormState({
    required this.draft,
    this.status = PurchaseFormStatus.loading,
    this.orderId,
    this.displayNumber,
    this.saved,
    this.failure,
  });

  final PurchaseFormStatus status;

  /// The draft being edited; `null` for a new order.
  final String? orderId;

  /// `OC-0003` of the draft being edited.
  final String? displayNumber;
  final PurchaseOrderDraft draft;

  /// The order as saved, once [status] is [PurchaseFormStatus.saved].
  final PurchaseOrder? saved;
  final Failure? failure;

  bool get isEditing => orderId != null;

  PurchaseTotals get totals => PurchaseTotals.of(draft);

  int get totalUnits => draft.lines.fold(
    0,
    (int sum, PurchaseDraftLine line) => sum + line.quantity,
  );

  bool get canSubmit =>
      status == PurchaseFormStatus.editing &&
      draft.supplierId != null &&
      draft.lines.isNotEmpty;

  PurchaseFormState copyWith({
    PurchaseFormStatus? status,
    PurchaseOrderDraft? draft,
    PurchaseOrder? saved,
    Failure? failure,
  }) => PurchaseFormState(
    status: status ?? this.status,
    orderId: orderId,
    displayNumber: displayNumber,
    draft: draft ?? this.draft,
    saved: saved ?? this.saved,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    orderId,
    displayNumber,
    draft,
    saved,
    failure,
  ];
}

/// "Nueva orden de compra" or the edit of a draft: supplier, products with
/// their units and cost, the order's discount and tax, dates and a note. A
/// new order may start from an `initialDraft` (the reorder list's).
class PurchaseFormCubit extends Cubit<PurchaseFormState> {
  PurchaseFormCubit({
    required String branchId,
    required GetPurchaseOrder getPurchaseOrder,
    required SavePurchaseOrder savePurchaseOrder,
    required GetProductPage getProductPage,
    required FindProductByCode findProductByCode,
    this.orderId,
    PurchaseOrderDraft? initialDraft,
  }) : _getPurchaseOrder = getPurchaseOrder,
       _savePurchaseOrder = savePurchaseOrder,
       _getProductPage = getProductPage,
       _findProductByCode = findProductByCode,
       super(
         PurchaseFormState(
           orderId: orderId,
           draft:
               initialDraft ??
               PurchaseOrderDraft(
                 supplierId: null,
                 branchId: branchId,
                 lines: const <PurchaseDraftLine>[],
               ),
         ),
       );

  /// The draft to edit; `null` for a new order.
  final String? orderId;
  final GetPurchaseOrder _getPurchaseOrder;
  final SavePurchaseOrder _savePurchaseOrder;
  final GetProductPage _getProductPage;
  final FindProductByCode _findProductByCode;

  Future<void> load() async {
    final String? id = orderId;
    if (id == null) {
      emit(state.copyWith(status: PurchaseFormStatus.editing));
      return;
    }
    switch (await _getPurchaseOrder(id)) {
      case Success<PurchaseOrder>(:final PurchaseOrder value):
        emit(
          PurchaseFormState(
            status: PurchaseFormStatus.editing,
            orderId: id,
            displayNumber: value.displayNumber,
            draft: value.toDraft(),
          ),
        );
      case Failed<PurchaseOrder>(:final Failure failure):
        emit(
          state.copyWith(status: PurchaseFormStatus.failure, failure: failure),
        );
    }
  }

  /// First page of the products matching [query], for the picker.
  Future<List<Product>> searchProducts(String query) async {
    final Result<ProductPage> result = await _getProductPage(
      ProductQuery(query: query),
    );
    return result.valueOrNull?.items ?? const <Product>[];
  }

  void supplierPicked({required String id, required String name}) =>
      _edit(supplierId: () => id, supplierName: () => name);

  /// Adds one unit of [product] (in [variant]) at its current cost; picking
  /// it again adds one more to its line.
  void addLine(Product product, {ProductVariant? variant}) {
    final List<PurchaseDraftLine> lines = state.draft.lines;
    final int index = lines.indexWhere(
      (PurchaseDraftLine line) =>
          line.productId == product.id && line.variantId == variant?.id,
    );
    _edit(
      lines: index == -1
          ? <PurchaseDraftLine>[
              ...lines,
              PurchaseDraftLine(
                productId: product.id,
                variantId: variant?.id,
                productName: product.name,
                variantLabel: variant?.label,
                quantity: 1,
                unitCost: product.costPrice,
              ),
            ]
          : <PurchaseDraftLine>[
              for (int i = 0; i < lines.length; i++)
                i == index
                    ? lines[i].copyWith(quantity: lines[i].quantity + 1)
                    : lines[i],
            ],
    );
  }

  /// Finds a scanned code; a variant or a simple product is added right
  /// away, a product with variants is returned so the screen asks which.
  Future<Result<ProductCodeMatch>> addByCode(String code) async {
    final Result<ProductCodeMatch> result = await _findProductByCode(code);
    if (result
        case Success<ProductCodeMatch>(
          value: ProductCodeMatch(:final Product product, :final variant),
        )
        when variant != null || !product.hasVariants) {
      addLine(product, variant: variant);
    }
    return result;
  }

  void quantityChanged(int index, int quantity) {
    if (quantity < 1) return;
    _replaceLine(index, state.draft.lines[index].copyWith(quantity: quantity));
  }

  void unitCostChanged(int index, double? cost) => _replaceLine(
    index,
    state.draft.lines[index].copyWith(unitCost: cost ?? 0),
  );

  void lineDiscountChanged(int index, double? discount) => _replaceLine(
    index,
    state.draft.lines[index].copyWith(discountAmount: discount ?? 0),
  );

  void removeLine(int index) =>
      _edit(lines: <PurchaseDraftLine>[...state.draft.lines]..removeAt(index));

  void discountChanged(double? amount) => _edit(discountAmount: amount ?? 0);

  void taxChanged(double? amount) => _edit(taxAmount: amount ?? 0);

  void expectedDateChanged(DateTime? date) => _edit(expectedDate: () => date);

  void dueDateChanged(DateTime? date) => _edit(dueDate: () => date);

  void noteChanged(String note) => _edit(note: () => note);

  /// "Guardar borrador" or, with [confirm], "Guardar y confirmar".
  Future<void> submit({bool confirm = false}) async {
    if (!state.canSubmit) return;
    emit(state.copyWith(status: PurchaseFormStatus.saving));
    final Result<PurchaseOrder> result = await _savePurchaseOrder((
      id: orderId,
      draft: state.draft,
      confirm: confirm,
    ));
    switch (result) {
      case Success<PurchaseOrder>(:final PurchaseOrder value):
        emit(state.copyWith(status: PurchaseFormStatus.saved, saved: value));
      case Failed<PurchaseOrder>(:final Failure failure):
        emit(
          state.copyWith(status: PurchaseFormStatus.editing, failure: failure),
        );
    }
  }

  void _replaceLine(int index, PurchaseDraftLine line) => _edit(
    lines: <PurchaseDraftLine>[
      for (int i = 0; i < state.draft.lines.length; i++)
        i == index ? line : state.draft.lines[i],
    ],
  );

  void _edit({
    String? Function()? supplierId,
    String? Function()? supplierName,
    DateTime? Function()? expectedDate,
    DateTime? Function()? dueDate,
    double? discountAmount,
    double? taxAmount,
    String? Function()? note,
    List<PurchaseDraftLine>? lines,
  }) {
    final PurchaseOrderDraft draft = state.draft;
    emit(
      state.copyWith(
        draft: PurchaseOrderDraft(
          supplierId: supplierId == null ? draft.supplierId : supplierId(),
          supplierName: supplierName == null
              ? draft.supplierName
              : supplierName(),
          branchId: draft.branchId,
          expectedDate: expectedDate == null
              ? draft.expectedDate
              : expectedDate(),
          dueDate: dueDate == null ? draft.dueDate : dueDate(),
          discountAmount: discountAmount ?? draft.discountAmount,
          taxAmount: taxAmount ?? draft.taxAmount,
          note: note == null ? draft.note : note(),
          lines: lines ?? draft.lines,
        ),
      ),
    );
  }
}
