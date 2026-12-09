import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/utils/result.dart';
import '../domain/suppliers.dart';

enum SuppliersStatus { loading, ready, failure }

final class SuppliersState extends Equatable {
  const SuppliersState({
    this.status = SuppliersStatus.loading,
    this.suppliers = const <Supplier>[],
    this.total = 0,
    this.page = 1,
    this.query = '',
    this.isLoadingMore = false,
    this.failure,
  });

  final SuppliersStatus status;

  /// By name, the pages loaded so far.
  final List<Supplier> suppliers;

  /// Matching the search, in every page.
  final int total;
  final int page;
  final String query;
  final bool isLoadingMore;
  final Failure? failure;

  bool get hasMore => suppliers.length < total;

  SuppliersState copyWith({
    SuppliersStatus? status,
    List<Supplier>? suppliers,
    int? total,
    int? page,
    String? query,
    bool? isLoadingMore,
    Failure? failure,
  }) => SuppliersState(
    status: status ?? this.status,
    suppliers: suppliers ?? this.suppliers,
    total: total ?? this.total,
    page: page ?? this.page,
    query: query ?? this.query,
    isLoadingMore: isLoadingMore ?? this.isLoadingMore,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    suppliers,
    total,
    page,
    query,
    isLoadingMore,
    failure,
  ];
}

/// "Proveedores" and the supplier picker: search by name or NIT, page by
/// page. The list of the screen also shows the inactive ones
/// ([includeInactive]); the picker does not.
class SuppliersCubit extends Cubit<SuppliersState> {
  SuppliersCubit({
    required SearchSuppliers searchSuppliers,
    this.includeInactive = false,
  }) : _searchSuppliers = searchSuppliers,
       super(const SuppliersState());

  final SearchSuppliers _searchSuppliers;
  final bool includeInactive;

  /// Answers to an older search are dropped.
  int _request = 0;

  Future<void> load() => search(state.query);

  Future<void> search(String query) async {
    final int request = ++_request;
    emit(state.copyWith(query: query, isLoadingMore: false));
    final Result<SupplierPage> result = await _searchSuppliers((
      query: query,
      page: 1,
      includeInactive: includeInactive,
    ));
    if (isClosed || request != _request) return;
    switch (result) {
      case Success<SupplierPage>(:final SupplierPage value):
        emit(
          state.copyWith(
            status: SuppliersStatus.ready,
            suppliers: value.items,
            total: value.total,
            page: 1,
          ),
        );
      case Failed<SupplierPage>(:final Failure failure):
        emit(state.copyWith(status: SuppliersStatus.failure, failure: failure));
    }
  }

  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    final int request = _request;
    emit(state.copyWith(isLoadingMore: true));
    final Result<SupplierPage> result = await _searchSuppliers((
      query: state.query,
      page: state.page + 1,
      includeInactive: includeInactive,
    ));
    if (isClosed || request != _request) return;
    switch (result) {
      case Success<SupplierPage>(:final SupplierPage value):
        emit(
          state.copyWith(
            suppliers: <Supplier>[...state.suppliers, ...value.items],
            total: value.total,
            page: value.page,
            isLoadingMore: false,
          ),
        );
      case Failed<SupplierPage>(:final Failure failure):
        emit(state.copyWith(isLoadingMore: false, failure: failure));
    }
  }
}
