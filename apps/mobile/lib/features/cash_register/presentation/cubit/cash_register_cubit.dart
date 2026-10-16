import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../domain/entities/cash_register.dart';
import '../../domain/entities/cash_session.dart';
import '../../domain/usecases/cash_register_usecases.dart';
import '../../domain/usecases/open_cash_session.dart';
import 'cash_register_state.dart';

/// Owns the cash drawer state for the whole session: the Ventas tab, the
/// dashboard and the sale screen all read it. The branch may have several
/// registers; this device works with the one chosen here (alone when
/// there is just one).
class CashRegisterCubit extends Cubit<CashRegisterState> {
  CashRegisterCubit({
    required GetCashRegisters getCashRegisters,
    required SelectCashRegister selectCashRegister,
    required OpenCashSession openCashSession,
  }) : _getCashRegisters = getCashRegisters,
       _selectCashRegister = selectCashRegister,
       _openCashSession = openCashSession,
       super(const CashRegisterState());

  final GetCashRegisters _getCashRegisters;
  final SelectCashRegister _selectCashRegister;
  final OpenCashSession _openCashSession;

  Future<void> load() async {
    emit(state.copyWith(status: CashRegisterStatus.loading));

    final CashRegisterChoice choice;
    switch (await _getCashRegisters(const NoParams())) {
      case Success<CashRegisterChoice>(:final CashRegisterChoice value):
        choice = value;
      case Failed<CashRegisterChoice>(:final failure):
        emit(
          state.copyWith(status: CashRegisterStatus.failure, failure: failure),
        );
        return;
    }
    final List<CashRegister> active = <CashRegister>[
      for (final CashRegister register in choice.registers)
        if (register.isActive) register,
    ];
    // Keep the chosen one while it is still active; alone, it is chosen.
    final String? selected =
        active.any((CashRegister r) => r.id == choice.selectedId)
        ? choice.selectedId
        : (active.length == 1 ? active.single.id : null);
    await _show(choice.registers, selected);
  }

  /// Works with [registerId]; when it is open, selling goes on in it.
  Future<void> selectRegister(String? registerId) async {
    emit(state.copyWith(status: CashRegisterStatus.loading));
    await _selectCashRegister(registerId);
    // Who has each register open may have changed meanwhile.
    await load();
  }

  /// Back to the register list without closing the open one.
  Future<void> changeRegister() => selectRegister(null);

  /// Opens the chosen register. Returns `true` when it succeeded so the
  /// caller can navigate.
  Future<bool> open(double openingAmount) async {
    emit(state.copyWith(status: CashRegisterStatus.submitting));

    switch (await _openCashSession(openingAmount)) {
      case Success<CashSession>(:final CashSession value):
        emit(state.copyWith(status: CashRegisterStatus.ready, session: value));
        return true;
      case Failed<CashSession>(:final failure):
        // Someone may have opened it meanwhile: show it as it is.
        if (failure.code == FailureCode.cashSessionAlreadyOpen) {
          await load();
        }
        emit(
          state.copyWith(status: CashRegisterStatus.failure, failure: failure),
        );
        return false;
    }
  }

  /// Called after the close-drawer flow finishes.
  Future<void> markAsClosed() async {
    emit(state.copyWith(status: CashRegisterStatus.ready, clearSession: true));
    await load();
  }

  Future<void> _show(List<CashRegister> registers, String? selected) async {
    final Result<CashSession?> session = await _selectCashRegister(selected);
    if (isClosed) return;
    emit(
      CashRegisterState(
        status: session is Failed<CashSession?>
            ? CashRegisterStatus.failure
            : CashRegisterStatus.ready,
        registers: registers,
        selectedRegisterId: selected,
        session: session.valueOrNull,
        failure: session.failureOrNull,
      ),
    );
  }
}
