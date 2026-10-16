import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/stock_transfer.dart';
import '../../domain/usecases/transfer_usecases.dart';

enum TransfersStatus { loading, ready, failure }

final class TransfersState extends Equatable {
  const TransfersState({
    this.status = TransfersStatus.loading,
    this.direction = TransferDirection.incoming,
    this.transfers = const <StockTransfer>[],
    this.failure,
  });

  final TransfersStatus status;
  final TransferDirection direction;
  final List<StockTransfer> transfers;
  final Failure? failure;

  TransfersState copyWith({
    TransfersStatus? status,
    TransferDirection? direction,
    List<StockTransfer>? transfers,
    Failure? failure,
  }) => TransfersState(
    status: status ?? this.status,
    direction: direction ?? this.direction,
    transfers: transfers ?? this.transfers,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[status, direction, transfers, failure];
}

/// "Transferencias": what is coming to the active branch and what it sent.
class TransfersCubit extends Cubit<TransfersState> {
  TransfersCubit({
    required GetTransfers getTransfers,
    TransferDirection initialDirection = TransferDirection.incoming,
  }) : _getTransfers = getTransfers,
       super(TransfersState(direction: initialDirection));

  final GetTransfers _getTransfers;

  /// Id of the latest load; answers to an older tab are dropped.
  int _loadId = 0;

  Future<void> load() async {
    final int id = ++_loadId;
    emit(state.copyWith(status: TransfersStatus.loading));
    final Result<List<StockTransfer>> result = await _getTransfers(
      state.direction,
    );
    if (id != _loadId || isClosed) return;
    switch (result) {
      case Success<List<StockTransfer>>(:final List<StockTransfer> value):
        emit(state.copyWith(status: TransfersStatus.ready, transfers: value));
      case Failed<List<StockTransfer>>(:final failure):
        emit(state.copyWith(status: TransfersStatus.failure, failure: failure));
    }
  }

  Future<void> directionSelected(TransferDirection direction) {
    emit(
      state.copyWith(direction: direction, transfers: const <StockTransfer>[]),
    );
    return load();
  }
}
