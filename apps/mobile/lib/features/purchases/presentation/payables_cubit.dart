import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/utils/result.dart';
import '../domain/purchase_orders.dart';

enum PayablesStatus { loading, ready, failure }

final class PayablesState extends Equatable {
  const PayablesState({
    this.status = PayablesStatus.loading,
    this.payables,
    this.failure,
  });

  final PayablesStatus status;
  final Payables? payables;
  final Failure? failure;

  @override
  List<Object?> get props => <Object?>[status, payables, failure];
}

/// "Por pagar" of Compras: what is owed to suppliers, oldest due first.
class PayablesCubit extends Cubit<PayablesState> {
  PayablesCubit({required GetPayables getPayables})
    : _getPayables = getPayables,
      super(const PayablesState());

  final GetPayables _getPayables;

  Future<void> load() async {
    final Result<Payables> result = await _getPayables(null);
    if (isClosed) return;
    switch (result) {
      case Success<Payables>(:final Payables value):
        emit(PayablesState(status: PayablesStatus.ready, payables: value));
      case Failed<Payables>(:final Failure failure):
        emit(
          PayablesState(
            status: state.payables == null
                ? PayablesStatus.failure
                : PayablesStatus.ready,
            payables: state.payables,
            failure: failure,
          ),
        );
    }
  }
}
