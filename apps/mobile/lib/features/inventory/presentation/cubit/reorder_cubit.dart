import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/services/external_launcher.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../../purchases/domain/purchase_orders.dart';
import '../../domain/stock_alerts.dart';

enum ReorderStatus { loading, ready, failure }

final class ReorderState extends Equatable {
  const ReorderState({
    this.status = ReorderStatus.loading,
    this.list,
    this.quantities = const <String, int>{},
    this.failure,
  });

  final ReorderStatus status;
  final ReorderList? list;

  /// Units to order by [ReorderItem.key]; 0 leaves the item out.
  final Map<String, int> quantities;
  final Failure? failure;

  int quantityOf(ReorderItem item) => quantities[item.key] ?? 0;

  bool isSelected(ReorderItem item) => quantityOf(item) > 0;

  /// How many items of [group] are going to be ordered.
  int selectedIn(ReorderGroup group) => group.items.where(isSelected).length;

  ReorderState copyWith({
    ReorderStatus? status,
    ReorderList? list,
    Map<String, int>? quantities,
    Failure? failure,
  }) => ReorderState(
    status: status ?? this.status,
    list: list ?? this.list,
    quantities: quantities ?? this.quantities,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[status, list, quantities, failure];
}

/// "Reponer stock": what is at or below its minimum in the active branch,
/// by the supplier it was last bought from. Every item starts chosen with
/// its suggested quantity; a group becomes a purchase order draft or a
/// WhatsApp message to its supplier.
class ReorderCubit extends Cubit<ReorderState> {
  ReorderCubit({
    required String branchId,
    required GetReorderList getReorderList,
    required ExternalLauncher launcher,
  }) : _branchId = branchId,
       _getReorderList = getReorderList,
       _launcher = launcher,
       super(const ReorderState());

  final String _branchId;
  final GetReorderList _getReorderList;
  final ExternalLauncher _launcher;

  /// Loads the list; the quantities already chosen are kept for the items
  /// still in it.
  Future<void> load() async {
    final Result<ReorderList> result = await _getReorderList(const NoParams());
    if (isClosed) return;
    switch (result) {
      case Success<ReorderList>(:final ReorderList value):
        emit(
          ReorderState(
            status: ReorderStatus.ready,
            list: value,
            quantities: <String, int>{
              for (final ReorderGroup group in value.groups)
                for (final ReorderItem item in group.items)
                  item.key:
                      state.quantities[item.key] ?? item.suggestedQuantity,
            },
          ),
        );
      case Failed<ReorderList>(:final Failure failure):
        emit(
          state.copyWith(
            status: state.list == null
                ? ReorderStatus.failure
                : ReorderStatus.ready,
            failure: failure,
          ),
        );
    }
  }

  /// Sets the units of [item]; below 0 counts as 0 (left out).
  void quantityChanged(ReorderItem item, int quantity) => emit(
    state.copyWith(
      quantities: <String, int>{
        ...state.quantities,
        item.key: quantity < 0 ? 0 : quantity,
      },
    ),
  );

  /// Leaves [item] out, or brings it back with its suggested quantity.
  void toggled(ReorderItem item) => quantityChanged(
    item,
    state.isSelected(item) ? 0 : item.suggestedQuantity,
  );

  /// A purchase order draft with the items chosen in [group].
  PurchaseOrderDraft draftFor(ReorderGroup group) =>
      group.toPurchaseDraft(branchId: _branchId, quantities: state.quantities);

  /// Sends [message] to the supplier of [group]: their WhatsApp chat when
  /// they have a phone, the share sheet otherwise.
  Future<Failure?> share(ReorderGroup group, String message) async {
    final String? phone = group.supplier?.phone;
    final Result<void> result = phone == null
        ? await _launcher.shareText(message)
        : await _launcher.openWhatsApp(phone: phone, message: message);
    return result.failureOrNull;
  }
}
