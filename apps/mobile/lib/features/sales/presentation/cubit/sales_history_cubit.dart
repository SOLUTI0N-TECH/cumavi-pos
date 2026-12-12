import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../../payment_methods/domain/usecases/payment_method_usecases.dart';
import '../../domain/entities/sale.dart';
import '../../domain/entities/sale_query.dart';
import '../../domain/entities/sales_day.dart';
import '../../domain/usecases/get_sales.dart';

enum SalesPeriod { today, yesterday, last7Days, custom }

enum SalesHistoryStatus { loading, ready, failure }

final class SalesHistoryState extends Equatable {
  const SalesHistoryState({
    this.status = SalesHistoryStatus.loading,
    this.period = SalesPeriod.today,
    this.customFrom,
    this.customTo,
    this.paymentMethod,
    this.methods = const <PaymentMethod>[],
    this.numberQuery = '',
    this.sales = const <Sale>[],
    this.nextCursor,
    this.isLoadingMore = false,
    this.failure,
  });

  final SalesHistoryStatus status;
  final SalesPeriod period;

  /// First and last day of [SalesPeriod.custom], both included.
  final DateTime? customFrom;
  final DateTime? customTo;

  /// `null` shows every method.
  final PaymentMethod? paymentMethod;

  /// Methods of the business to filter by (also the inactive ones).
  final List<PaymentMethod> methods;

  /// Sale number typed in the search, as typed (`#141`, `0141`…).
  final String numberQuery;

  /// Newest first.
  final List<Sale> sales;

  /// Continues the list; `null` once it is all loaded.
  final String? nextCursor;
  final bool isLoadingMore;
  final Failure? failure;

  bool get hasMore => nextCursor != null;

  /// The number to look for, or `null` when the search has no digits.
  int? get searchedNumber =>
      int.tryParse(numberQuery.replaceAll(RegExp(r'\D'), ''));

  /// Searching by number looks through every date.
  bool get isSearchingNumber => searchedNumber != null;

  List<SalesDay> get days => SalesDay.group(sales);

  /// Money of the listed sales; cancelled ones don't count.
  double get total => sales
      .where((Sale sale) => !sale.isCancelled)
      .fold(0, (double sum, Sale sale) => sum + sale.total);

  SalesHistoryState copyWith({
    SalesHistoryStatus? status,
    SalesPeriod? period,
    DateTime? customFrom,
    DateTime? customTo,
    String? numberQuery,
    List<PaymentMethod>? methods,
    List<Sale>? sales,
    String? Function()? nextCursor,
    bool? isLoadingMore,
    Failure? failure,
  }) => SalesHistoryState(
    status: status ?? this.status,
    period: period ?? this.period,
    customFrom: customFrom ?? this.customFrom,
    customTo: customTo ?? this.customTo,
    paymentMethod: paymentMethod,
    methods: methods ?? this.methods,
    numberQuery: numberQuery ?? this.numberQuery,
    sales: sales ?? this.sales,
    nextCursor: nextCursor == null ? this.nextCursor : nextCursor(),
    isLoadingMore: isLoadingMore ?? this.isLoadingMore,
    failure: failure,
  );

  /// Same state with another method filter; `null` clears it.
  SalesHistoryState withPaymentMethod(PaymentMethod? method) =>
      SalesHistoryState(
        status: status,
        period: period,
        customFrom: customFrom,
        customTo: customTo,
        paymentMethod: method,
        methods: methods,
        numberQuery: numberQuery,
        sales: sales,
        nextCursor: nextCursor,
        failure: failure,
      );

  @override
  List<Object?> get props => <Object?>[
    status,
    period,
    customFrom,
    customTo,
    paymentMethod,
    methods,
    numberQuery,
    sales,
    nextCursor,
    isLoadingMore,
    failure,
  ];
}

/// "Historial de ventas": past sales by period, payment method or number.
class SalesHistoryCubit extends Cubit<SalesHistoryState> {
  SalesHistoryCubit({
    required GetSalePage getSalePage,
    required GetPaymentMethods getPaymentMethods,
    DateTime Function()? clock,
  }) : _getSalePage = getSalePage,
       _getPaymentMethods = getPaymentMethods,
       _clock = clock ?? DateTime.now,
       super(const SalesHistoryState());

  final GetSalePage _getSalePage;
  final GetPaymentMethods _getPaymentMethods;
  final DateTime Function() _clock;

  Future<void> load() async {
    final List<PaymentMethod>? methods = (await _getPaymentMethods(true))
        .valueOrNull;
    if (methods != null && !isClosed) emit(state.copyWith(methods: methods));
    await _search();
  }

  Future<void> periodSelected(SalesPeriod period) {
    emit(state.copyWith(period: period));
    return _search();
  }

  /// A custom range, from its first to its last day.
  Future<void> rangeSelected(DateTime from, DateTime to) {
    emit(
      state.copyWith(
        period: SalesPeriod.custom,
        customFrom: _day(from),
        customTo: _day(to),
      ),
    );
    return _search();
  }

  Future<void> paymentMethodSelected(PaymentMethod? method) {
    emit(state.withPaymentMethod(method));
    return _search();
  }

  Future<void> numberChanged(String query) {
    emit(state.copyWith(numberQuery: query));
    return _search();
  }

  /// Next page, appended (the list asks for it near the end).
  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    final SaleQuery query = _query();
    emit(state.copyWith(isLoadingMore: true));
    final Result<SalePage> result = await _getSalePage((
      query: query,
      cursor: state.nextCursor,
    ));
    if (query != _query() || isClosed) return;
    switch (result) {
      case Success<SalePage>(:final SalePage value):
        emit(
          state.copyWith(
            sales: <Sale>[...state.sales, ...value.items],
            nextCursor: () => value.nextCursor,
            isLoadingMore: false,
          ),
        );
      case Failed<SalePage>(:final failure):
        emit(state.copyWith(isLoadingMore: false, failure: failure));
    }
  }

  Future<void> _search() async {
    final SaleQuery query = _query();
    emit(state.copyWith(status: SalesHistoryStatus.loading));
    final Result<SalePage> result = await _getSalePage((
      query: query,
      cursor: null,
    ));
    // A newer filter may have been picked while this one was loading.
    if (query != _query()) return;
    switch (result) {
      case Success<SalePage>(:final SalePage value):
        emit(
          state.copyWith(
            status: SalesHistoryStatus.ready,
            sales: value.items,
            nextCursor: () => value.nextCursor,
            isLoadingMore: false,
          ),
        );
      case Failed<SalePage>(:final failure):
        emit(
          state.copyWith(status: SalesHistoryStatus.failure, failure: failure),
        );
    }
  }

  SaleQuery _query() {
    final int? number = state.searchedNumber;
    if (number != null) return SaleQuery(number: number);

    final DateTime today = _day(_clock());
    final DateTime tomorrow = _nextDay(today);
    final (DateTime from, DateTime to) = switch (state.period) {
      SalesPeriod.today => (today, tomorrow),
      SalesPeriod.yesterday => (_previousDay(today), today),
      SalesPeriod.last7Days => (
        DateTime(today.year, today.month, today.day - 6),
        tomorrow,
      ),
      SalesPeriod.custom => (
        state.customFrom ?? today,
        _nextDay(state.customTo ?? today),
      ),
    };
    return SaleQuery(from: from, to: to, paymentMethod: state.paymentMethod);
  }

  static DateTime _day(DateTime moment) =>
      DateTime(moment.year, moment.month, moment.day);

  // Calendar arithmetic, safe across daylight saving changes.
  static DateTime _nextDay(DateTime day) =>
      DateTime(day.year, day.month, day.day + 1);

  static DateTime _previousDay(DateTime day) =>
      DateTime(day.year, day.month, day.day - 1);
}
