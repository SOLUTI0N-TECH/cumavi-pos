import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/stock_transfer.dart';
import '../../domain/usecases/transfer_usecases.dart';

enum TransferDetailStatus { loading, ready, failure }

final class TransferDetailState extends Equatable {
  const TransferDetailState({
    this.status = TransferDetailStatus.loading,
    this.transfer,
    this.received = const <int>[],
    this.isBusy = false,
    this.failure,
  });

  final TransferDetailStatus status;
  final StockTransfer? transfer;

  /// Units that arrived of each line, while receiving; they start at the
  /// units sent.
  final List<int> received;

  /// Sending, receiving or cancelling.
  final bool isBusy;
  final Failure? failure;

  int get totalReceived =>
      received.fold(0, (int sum, int units) => sum + units);

  int get totalShortage => (transfer?.totalUnits ?? 0) - totalReceived;

  TransferDetailState copyWith({
    TransferDetailStatus? status,
    StockTransfer? transfer,
    List<int>? received,
    bool? isBusy,
    Failure? failure,
  }) => TransferDetailState(
    status: status ?? this.status,
    transfer: transfer ?? this.transfer,
    received: received ?? this.received,
    isBusy: isBusy ?? this.isBusy,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    transfer,
    received,
    isBusy,
    failure,
  ];
}

/// One transfer: the origin sends or cancels it, the destination receives
/// it line by line.
class TransferDetailCubit extends Cubit<TransferDetailState> {
  TransferDetailCubit({
    required this.transferId,
    required GetTransfer getTransfer,
    required SendTransfer sendTransfer,
    required ReceiveTransfer receiveTransfer,
    required CancelTransfer cancelTransfer,
  }) : _getTransfer = getTransfer,
       _sendTransfer = sendTransfer,
       _receiveTransfer = receiveTransfer,
       _cancelTransfer = cancelTransfer,
       super(const TransferDetailState());

  final String transferId;
  final GetTransfer _getTransfer;
  final SendTransfer _sendTransfer;
  final ReceiveTransfer _receiveTransfer;
  final CancelTransfer _cancelTransfer;

  Future<void> load() async {
    switch (await _getTransfer(transferId)) {
      case Success<StockTransfer>(:final StockTransfer value):
        _show(value);
      case Failed<StockTransfer>(:final failure):
        emit(
          state.copyWith(
            status: TransferDetailStatus.failure,
            failure: failure,
          ),
        );
    }
  }

  void receivedChanged(int index, int units) {
    final StockTransfer? transfer = state.transfer;
    if (transfer == null ||
        units < 0 ||
        units > transfer.lines[index].quantitySent) {
      return;
    }
    emit(
      state.copyWith(
        received: <int>[
          for (int i = 0; i < state.received.length; i++)
            i == index ? units : state.received[i],
        ],
      ),
    );
  }

  Future<bool> send() => _run(() => _sendTransfer(transferId));

  Future<bool> cancel() => _run(() => _cancelTransfer(transferId));

  Future<bool> receive() => _run(
    () =>
        _receiveTransfer((transfer: state.transfer!, received: state.received)),
  );

  Future<bool> _run(Future<Result<StockTransfer>> Function() action) async {
    if (state.isBusy || state.transfer == null) return false;
    emit(state.copyWith(isBusy: true));
    final Result<StockTransfer> result = await action();
    switch (result) {
      case Success<StockTransfer>(:final StockTransfer value):
        _show(value);
        return true;
      case Failed<StockTransfer>(:final failure):
        emit(state.copyWith(isBusy: false, failure: failure));
        return false;
    }
  }

  void _show(StockTransfer transfer) => emit(
    TransferDetailState(
      status: TransferDetailStatus.ready,
      transfer: transfer,
      received: <int>[
        for (final StockTransferLine line in transfer.lines)
          line.quantityReceived ?? line.quantitySent,
      ],
    ),
  );
}
