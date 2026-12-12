import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../../catalog/domain/services/photo_capturer.dart';
import '../../domain/entities/cash_movement.dart';
import '../../domain/usecases/cash_movement_usecases.dart';

enum CashMovementsStatus { loading, ready, failure }

final class CashMovementsState extends Equatable {
  const CashMovementsState({
    this.status = CashMovementsStatus.loading,
    this.movements = const <CashMovement>[],
    this.isSaving = false,
    this.failure,
  });

  final CashMovementsStatus status;

  /// Newest first.
  final List<CashMovement> movements;
  final bool isSaving;
  final Failure? failure;

  double get totalIn => _total(CashMovementType.cashIn);

  double get totalOut => _total(CashMovementType.cashOut);

  double _total(CashMovementType type) => movements
      .where((CashMovement m) => m.type == type)
      .fold(0, (double sum, CashMovement m) => sum + m.amount);

  CashMovementsState copyWith({
    CashMovementsStatus? status,
    List<CashMovement>? movements,
    bool? isSaving,
    Failure? failure,
  }) => CashMovementsState(
    status: status ?? this.status,
    movements: movements ?? this.movements,
    isSaving: isSaving ?? this.isSaving,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[status, movements, isSaving, failure];
}

/// "Entradas y salidas" of the open drawer.
class CashMovementsCubit extends Cubit<CashMovementsState> {
  CashMovementsCubit({
    required GetCashMovements getCashMovements,
    required RecordCashMovement recordCashMovement,
    required PickImage pickImage,
  }) : _getCashMovements = getCashMovements,
       _recordCashMovement = recordCashMovement,
       _pickImage = pickImage,
       super(const CashMovementsState());

  final GetCashMovements _getCashMovements;
  final RecordCashMovement _recordCashMovement;
  final PickImage _pickImage;

  Future<void> load() async {
    switch (await _getCashMovements(const NoParams())) {
      case Success<List<CashMovement>>(:final List<CashMovement> value):
        emit(
          state.copyWith(
            status: CashMovementsStatus.ready,
            movements: value.reversed.toList(),
          ),
        );
      case Failed<List<CashMovement>>(:final failure):
        emit(
          state.copyWith(status: CashMovementsStatus.failure, failure: failure),
        );
    }
  }

  /// The receipt's photo; `null` when cancelled or failed.
  Future<String?> pickPhoto(PhotoSource source) async {
    final Result<String?> picked = await _pickImage(source);
    if (picked case Failed<String?>(:final failure)) {
      emit(state.copyWith(failure: failure));
    }
    return picked.valueOrNull;
  }

  Future<bool> record(CashMovementDraft draft) async {
    emit(state.copyWith(isSaving: true));
    final Result<CashMovement> result = await _recordCashMovement(draft);
    switch (result) {
      case Success<CashMovement>(:final CashMovement value):
        emit(
          state.copyWith(
            isSaving: false,
            movements: <CashMovement>[value, ...state.movements],
          ),
        );
        return true;
      case Failed<CashMovement>(:final failure):
        emit(state.copyWith(isSaving: false, failure: failure));
        return false;
    }
  }
}
