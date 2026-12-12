import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/stock_movement.dart';
import '../../domain/usecases/stock_usecases.dart';

/// Kinds of movement the history filters by.
enum MovementFilter {
  all(null),
  purchases(<StockMovementType>{StockMovementType.purchase}),
  adjustments(<StockMovementType>{StockMovementType.adjustment}),
  sales(<StockMovementType>{
    StockMovementType.sale,
    StockMovementType.cancellation,
    StockMovementType.saleReturn,
  }),
  transfers(<StockMovementType>{
    StockMovementType.transferOut,
    StockMovementType.transferIn,
  }),
  initial(<StockMovementType>{StockMovementType.initial});

  const MovementFilter(this.types);

  final Set<StockMovementType>? types;
}

/// How far back the history looks.
enum MovementPeriod { last7Days, last30Days, all }

enum StockMovementsStatus { loading, ready, failure }

final class StockMovementsState extends Equatable {
  const StockMovementsState({
    this.status = StockMovementsStatus.loading,
    this.filter = MovementFilter.all,
    this.period = MovementPeriod.last30Days,
    this.movements = const <StockMovement>[],
    this.nextCursor,
    this.isLoadingMore = false,
    this.failure,
  });

  final StockMovementsStatus status;
  final MovementFilter filter;
  final MovementPeriod period;
  final List<StockMovement> movements;

  /// Continues the history; `null` once it is all loaded.
  final String? nextCursor;
  final bool isLoadingMore;
  final Failure? failure;

  bool get hasMore => nextCursor != null;

  StockMovementsState copyWith({
    StockMovementsStatus? status,
    MovementFilter? filter,
    MovementPeriod? period,
    List<StockMovement>? movements,
    String? Function()? nextCursor,
    bool? isLoadingMore,
    Failure? failure,
  }) => StockMovementsState(
    status: status ?? this.status,
    filter: filter ?? this.filter,
    period: period ?? this.period,
    movements: movements ?? this.movements,
    nextCursor: nextCursor == null ? this.nextCursor : nextCursor(),
    isLoadingMore: isLoadingMore ?? this.isLoadingMore,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    filter,
    period,
    movements,
    nextCursor,
    isLoadingMore,
    failure,
  ];
}

/// "Movimientos de stock" of the whole store, or of one product, a page at
/// a time.
class StockMovementsCubit extends Cubit<StockMovementsState> {
  StockMovementsCubit({
    required GetStockMovementPage getStockMovementPage,
    this.productId,
    DateTime Function()? clock,
  }) : _getStockMovementPage = getStockMovementPage,
       _clock = clock ?? DateTime.now,
       // A product's history is short: show all of it.
       super(
         StockMovementsState(
           period: productId == null
               ? MovementPeriod.last30Days
               : MovementPeriod.all,
         ),
       );

  final GetStockMovementPage _getStockMovementPage;
  final DateTime Function() _clock;

  /// `null` shows every product.
  final String? productId;

  Future<void> load() => _search();

  Future<void> filterSelected(MovementFilter filter) {
    emit(state.copyWith(filter: filter));
    return _search();
  }

  Future<void> periodSelected(MovementPeriod period) {
    emit(state.copyWith(period: period));
    return _search();
  }

  /// Id of the latest search; pages of an older one are ignored.
  int _searchId = 0;

  /// Next page, appended (the list asks for it near the end).
  Future<void> loadMore() async {
    if (!state.hasMore || state.isLoadingMore) return;
    final int id = _searchId;
    emit(state.copyWith(isLoadingMore: true));
    final Result<StockMovementPage> result = await _getStockMovementPage((
      query: _query(),
      cursor: state.nextCursor,
    ));
    if (id != _searchId || isClosed) return;
    switch (result) {
      case Success<StockMovementPage>(:final StockMovementPage value):
        emit(
          state.copyWith(
            movements: <StockMovement>[...state.movements, ...value.items],
            nextCursor: () => value.nextCursor,
            isLoadingMore: false,
          ),
        );
      case Failed<StockMovementPage>(:final failure):
        emit(state.copyWith(isLoadingMore: false, failure: failure));
    }
  }

  StockMovementQuery _query() {
    final DateTime now = _clock();
    return StockMovementQuery(
      productId: productId,
      types: state.filter.types,
      from: switch (state.period) {
        MovementPeriod.last7Days => DateTime(now.year, now.month, now.day - 6),
        MovementPeriod.last30Days => DateTime(
          now.year,
          now.month,
          now.day - 29,
        ),
        MovementPeriod.all => null,
      },
    );
  }

  Future<void> _search() async {
    final int id = ++_searchId;
    emit(state.copyWith(status: StockMovementsStatus.loading));
    final Result<StockMovementPage> result = await _getStockMovementPage((
      query: _query(),
      cursor: null,
    ));
    if (id != _searchId || isClosed) return;
    switch (result) {
      case Success<StockMovementPage>(:final StockMovementPage value):
        emit(
          state.copyWith(
            status: StockMovementsStatus.ready,
            movements: value.items,
            nextCursor: () => value.nextCursor,
            isLoadingMore: false,
          ),
        );
      case Failed<StockMovementPage>(:final failure):
        emit(
          state.copyWith(
            status: StockMovementsStatus.failure,
            failure: failure,
          ),
        );
    }
  }
}
