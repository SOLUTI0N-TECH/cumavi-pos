import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/utils/result.dart';
import '../domain/purchase_orders.dart';

enum PurchaseOrdersStatus { loading, ready, failure }

final class PurchaseOrdersState extends Equatable {
  const PurchaseOrdersState({
    this.status = PurchaseOrdersStatus.loading,
    this.filter = PurchaseListFilter.all,
    this.orders = const <PurchaseOrder>[],
    this.nextCursor,
    this.isLoadingMore = false,
    this.failure,
  });

  final PurchaseOrdersStatus status;
  final PurchaseListFilter filter;

  /// Newest first.
  final List<PurchaseOrder> orders;
  final String? nextCursor;
  final bool isLoadingMore;
  final Failure? failure;

  bool get hasMore => nextCursor != null;

  PurchaseOrdersState copyWith({
    PurchaseOrdersStatus? status,
    PurchaseListFilter? filter,
    List<PurchaseOrder>? orders,
    String? Function()? nextCursor,
    bool? isLoadingMore,
    Failure? failure,
  }) => PurchaseOrdersState(
    status: status ?? this.status,
    filter: filter ?? this.filter,
    orders: orders ?? this.orders,
    nextCursor: nextCursor == null ? this.nextCursor : nextCursor(),
    isLoadingMore: isLoadingMore ?? this.isLoadingMore,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    filter,
    orders,
    nextCursor,
    isLoadingMore,
    failure,
  ];
}

/// "Órdenes" of Compras: newest first, by status chip, page by page.
class PurchaseOrdersCubit extends Cubit<PurchaseOrdersState> {
  PurchaseOrdersCubit({required GetPurchaseOrders getPurchaseOrders})
    : _getPurchaseOrders = getPurchaseOrders,
      super(const PurchaseOrdersState());

  final GetPurchaseOrders _getPurchaseOrders;

  /// Bumped on every reload: an older answer is dropped.
  int _request = 0;

  Future<void> load() => _reload(state.filter);

  Future<void> filterChanged(PurchaseListFilter filter) {
    if (filter == state.filter &&
        state.status != PurchaseOrdersStatus.failure) {
      return Future<void>.value();
    }
    return _reload(filter);
  }

  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    final int request = _request;
    emit(state.copyWith(isLoadingMore: true));
    final Result<PurchaseOrderPage> result = await _getPurchaseOrders((
      filter: state.filter,
      cursor: state.nextCursor,
    ));
    if (isClosed || request != _request) return;
    emit(
      state.copyWith(
        isLoadingMore: false,
        orders: <PurchaseOrder>[...state.orders, ...?result.valueOrNull?.items],
        // The last page has no cursor; a failure keeps it to retry.
        nextCursor: result is Success<PurchaseOrderPage>
            ? () => result.value.nextCursor
            : null,
        failure: result.failureOrNull,
      ),
    );
  }

  Future<void> _reload(PurchaseListFilter filter) async {
    final int request = ++_request;
    emit(
      PurchaseOrdersState(
        filter: filter,
        orders: filter == state.filter ? state.orders : const <PurchaseOrder>[],
        status: filter == state.filter && state.orders.isNotEmpty
            ? PurchaseOrdersStatus.ready
            : PurchaseOrdersStatus.loading,
      ),
    );
    final Result<PurchaseOrderPage> result = await _getPurchaseOrders((
      filter: filter,
      cursor: null,
    ));
    if (isClosed || request != _request) return;
    switch (result) {
      case Success<PurchaseOrderPage>(:final PurchaseOrderPage value):
        emit(
          PurchaseOrdersState(
            status: PurchaseOrdersStatus.ready,
            filter: filter,
            orders: value.items,
            nextCursor: value.nextCursor,
          ),
        );
      case Failed<PurchaseOrderPage>(:final Failure failure):
        emit(
          PurchaseOrdersState(
            status: PurchaseOrdersStatus.failure,
            filter: filter,
            failure: failure,
          ),
        );
    }
  }
}
