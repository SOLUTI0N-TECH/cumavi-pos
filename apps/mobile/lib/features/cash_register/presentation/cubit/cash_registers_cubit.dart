import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/cash_register.dart';
import '../../domain/usecases/cash_register_usecases.dart';

enum CashRegistersStatus { loading, ready, failure }

final class CashRegistersState extends Equatable {
  const CashRegistersState({
    this.status = CashRegistersStatus.loading,
    this.registers = const <CashRegister>[],
    this.isBusy = false,
    this.failure,
  });

  final CashRegistersStatus status;
  final List<CashRegister> registers;
  final bool isBusy;
  final Failure? failure;

  CashRegistersState copyWith({
    CashRegistersStatus? status,
    List<CashRegister>? registers,
    bool? isBusy,
    Failure? failure,
  }) => CashRegistersState(
    status: status ?? this.status,
    registers: registers ?? this.registers,
    isBusy: isBusy ?? this.isBusy,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[status, registers, isBusy, failure];
}

/// "Cajas": the registers of the active branch (`cash_register.manage`).
class CashRegistersCubit extends Cubit<CashRegistersState> {
  CashRegistersCubit({
    required GetCashRegisters getCashRegisters,
    required CreateCashRegister createCashRegister,
    required UpdateCashRegister updateCashRegister,
  }) : _getCashRegisters = getCashRegisters,
       _createCashRegister = createCashRegister,
       _updateCashRegister = updateCashRegister,
       super(const CashRegistersState());

  final GetCashRegisters _getCashRegisters;
  final CreateCashRegister _createCashRegister;
  final UpdateCashRegister _updateCashRegister;

  Future<void> load() async {
    switch (await _getCashRegisters(const NoParams())) {
      case Success<CashRegisterChoice>(:final CashRegisterChoice value):
        emit(
          state.copyWith(
            status: CashRegistersStatus.ready,
            registers: value.registers,
            isBusy: false,
          ),
        );
      case Failed<CashRegisterChoice>(:final failure):
        emit(
          state.copyWith(
            status: CashRegistersStatus.failure,
            isBusy: false,
            failure: failure,
          ),
        );
    }
  }

  Future<bool> create(String name) => _run(() => _createCashRegister(name));

  Future<bool> rename(CashRegister register, String name) => _run(
    () => _updateCashRegister((id: register.id, name: name, isActive: null)),
  );

  Future<bool> activeChanged(CashRegister register, {required bool active}) =>
      _run(
        () => _updateCashRegister((
          id: register.id,
          name: null,
          isActive: active,
        )),
      );

  Future<bool> _run(Future<Result<CashRegister>> Function() action) async {
    emit(state.copyWith(isBusy: true));
    final Result<CashRegister> result = await action();
    if (result case Failed<CashRegister>(:final failure)) {
      emit(state.copyWith(isBusy: false, failure: failure));
      return false;
    }
    await load();
    return true;
  }
}
