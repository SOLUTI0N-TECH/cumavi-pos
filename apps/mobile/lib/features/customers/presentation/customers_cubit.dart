import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/utils/result.dart';
import '../domain/customers.dart';

enum CustomersStatus { loading, ready, failure }

final class CustomersState extends Equatable {
  const CustomersState({
    this.status = CustomersStatus.loading,
    this.customers = const <Customer>[],
    this.total = 0,
    this.page = 1,
    this.query = '',
    this.isLoadingMore = false,
    this.failure,
  });

  final CustomersStatus status;

  /// By name, the pages loaded so far.
  final List<Customer> customers;

  /// Matching the search, in every page.
  final int total;
  final int page;
  final String query;
  final bool isLoadingMore;
  final Failure? failure;

  bool get hasMore => customers.length < total;

  CustomersState copyWith({
    CustomersStatus? status,
    List<Customer>? customers,
    int? total,
    int? page,
    String? query,
    bool? isLoadingMore,
    Failure? failure,
  }) => CustomersState(
    status: status ?? this.status,
    customers: customers ?? this.customers,
    total: total ?? this.total,
    page: page ?? this.page,
    query: query ?? this.query,
    isLoadingMore: isLoadingMore ?? this.isLoadingMore,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    customers,
    total,
    page,
    query,
    isLoadingMore,
    failure,
  ];
}

/// "Clientes", and the picker of the checkout: search by name, phone or
/// document, page by page.
class CustomersCubit extends Cubit<CustomersState> {
  CustomersCubit({required SearchCustomers searchCustomers})
    : _searchCustomers = searchCustomers,
      super(const CustomersState());

  final SearchCustomers _searchCustomers;

  /// Answers to an older search are dropped.
  int _request = 0;

  Future<void> load() => search(state.query);

  Future<void> search(String query) async {
    final int request = ++_request;
    emit(state.copyWith(query: query, isLoadingMore: false));
    final Result<CustomerPage> result = await _searchCustomers((
      query: query,
      page: 1,
    ));
    if (isClosed || request != _request) return;
    switch (result) {
      case Success<CustomerPage>(:final CustomerPage value):
        emit(
          state.copyWith(
            status: CustomersStatus.ready,
            customers: value.items,
            total: value.total,
            page: 1,
          ),
        );
      case Failed<CustomerPage>(:final Failure failure):
        emit(state.copyWith(status: CustomersStatus.failure, failure: failure));
    }
  }

  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    final int request = _request;
    emit(state.copyWith(isLoadingMore: true));
    final Result<CustomerPage> result = await _searchCustomers((
      query: state.query,
      page: state.page + 1,
    ));
    if (isClosed || request != _request) return;
    switch (result) {
      case Success<CustomerPage>(:final CustomerPage value):
        emit(
          state.copyWith(
            customers: <Customer>[...state.customers, ...value.items],
            total: value.total,
            page: value.page,
            isLoadingMore: false,
          ),
        );
      case Failed<CustomerPage>(:final Failure failure):
        emit(state.copyWith(isLoadingMore: false, failure: failure));
    }
  }
}
