import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/utils/result.dart';
import '../../sales/domain/entities/sale.dart';
import '../../sales/domain/entities/sale_query.dart';
import '../domain/customers.dart';

enum CustomerDetailStatus { loading, ready, failure }

final class CustomerDetailState extends Equatable {
  const CustomerDetailState({
    this.status = CustomerDetailStatus.loading,
    this.customer,
    this.sales = const <Sale>[],
    this.nextCursor,
    this.salesFailure,
    this.isBusy = false,
    this.failure,
  });

  final CustomerDetailStatus status;
  final Customer? customer;

  /// Their purchases, newest first (empty without `sale.view_all`).
  final List<Sale> sales;
  final String? nextCursor;

  /// The history could not be loaded; the rest of the card still shows.
  final Failure? salesFailure;
  final bool isBusy;
  final Failure? failure;

  bool get hasMoreSales => nextCursor != null;

  CustomerDetailState copyWith({
    CustomerDetailStatus? status,
    Customer? customer,
    List<Sale>? sales,
    String? Function()? nextCursor,
    Failure? Function()? salesFailure,
    bool? isBusy,
    Failure? failure,
  }) => CustomerDetailState(
    status: status ?? this.status,
    customer: customer ?? this.customer,
    sales: sales ?? this.sales,
    nextCursor: nextCursor == null ? this.nextCursor : nextCursor(),
    salesFailure: salesFailure == null ? this.salesFailure : salesFailure(),
    isBusy: isBusy ?? this.isBusy,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    customer,
    sales,
    nextCursor,
    salesFailure,
    isBusy,
    failure,
  ];
}

/// One customer: their data, totals and purchases; edit or delete them.
class CustomerDetailCubit extends Cubit<CustomerDetailState> {
  CustomerDetailCubit({
    required String customerId,
    required GetCustomer getCustomer,
    required GetCustomerSales getCustomerSales,
    required SaveCustomer saveCustomer,
    required DeleteCustomer deleteCustomer,
  }) : _customerId = customerId,
       _getCustomer = getCustomer,
       _getCustomerSales = getCustomerSales,
       _saveCustomer = saveCustomer,
       _deleteCustomer = deleteCustomer,
       super(const CustomerDetailState());

  final String _customerId;
  final GetCustomer _getCustomer;
  final GetCustomerSales _getCustomerSales;
  final SaveCustomer _saveCustomer;
  final DeleteCustomer _deleteCustomer;

  /// [withSales] when the user may see every sale (`sale.view_all`).
  Future<void> load({required bool withSales}) async {
    switch (await _getCustomer(_customerId)) {
      case Success<Customer>(:final Customer value):
        emit(
          state.copyWith(
            status: CustomerDetailStatus.ready,
            customer: value,
            isBusy: false,
          ),
        );
      case Failed<Customer>(:final Failure failure):
        emit(
          state.copyWith(
            status: CustomerDetailStatus.failure,
            isBusy: false,
            failure: failure,
          ),
        );
        return;
    }
    if (withSales) await _loadSales(null);
  }

  Future<void> loadMoreSales() async {
    final String? cursor = state.nextCursor;
    if (cursor == null || state.isBusy) return;
    await _loadSales(cursor);
  }

  Future<void> _loadSales(String? cursor) async {
    final Result<SalePage> result = await _getCustomerSales((
      customerId: _customerId,
      cursor: cursor,
    ));
    if (isClosed) return;
    switch (result) {
      case Success<SalePage>(:final SalePage value):
        emit(
          state.copyWith(
            sales: cursor == null
                ? value.items
                : <Sale>[...state.sales, ...value.items],
            nextCursor: () => value.nextCursor,
            salesFailure: () => null,
          ),
        );
      case Failed<SalePage>(:final Failure failure):
        emit(state.copyWith(salesFailure: () => failure));
    }
  }

  /// Saves the edit; on success the card shows the new data.
  Future<Result<Customer>> save(CustomerDraft draft) async {
    final Result<Customer> result = await _saveCustomer((
      id: _customerId,
      draft: draft,
    ));
    if (result case Success<Customer>(:final Customer value) when !isClosed) {
      emit(state.copyWith(customer: value));
    }
    return result;
  }

  Future<bool> delete() async {
    emit(state.copyWith(isBusy: true));
    final Result<void> result = await _deleteCustomer(_customerId);
    if (isClosed) return result.failureOrNull == null;
    emit(state.copyWith(isBusy: false, failure: result.failureOrNull));
    return result.failureOrNull == null;
  }
}
