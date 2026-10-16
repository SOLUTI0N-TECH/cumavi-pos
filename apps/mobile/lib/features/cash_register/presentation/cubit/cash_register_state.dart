import 'package:equatable/equatable.dart';

import '../../../../core/error/failure.dart';
import '../../domain/entities/cash_register.dart';
import '../../domain/entities/cash_session.dart';

enum CashRegisterStatus { initial, loading, ready, submitting, failure }

final class CashRegisterState extends Equatable {
  const CashRegisterState({
    this.status = CashRegisterStatus.initial,
    this.session,
    this.registers = const <CashRegister>[],
    this.selectedRegisterId,
    this.failure,
  });

  final CashRegisterStatus status;

  /// Open session of the chosen register, `null` when it is closed.
  final CashSession? session;

  /// Registers of the active branch.
  final List<CashRegister> registers;

  /// The register this device works with.
  final String? selectedRegisterId;
  final Failure? failure;

  bool get isOpen => session?.isOpen ?? false;

  bool get isBusy =>
      status == CashRegisterStatus.loading ||
      status == CashRegisterStatus.submitting ||
      status == CashRegisterStatus.initial;

  List<CashRegister> get activeRegisters =>
      registers.where((CashRegister register) => register.isActive).toList();

  CashRegister? get selectedRegister => registers
      .where((CashRegister register) => register.id == selectedRegisterId)
      .firstOrNull;

  /// Another register could be chosen.
  bool get canSwitchRegister => activeRegisters.length > 1;

  CashRegisterState copyWith({
    CashRegisterStatus? status,
    CashSession? session,
    bool clearSession = false,
    List<CashRegister>? registers,
    String? Function()? selectedRegisterId,
    Failure? failure,
  }) {
    return CashRegisterState(
      status: status ?? this.status,
      session: clearSession ? null : session ?? this.session,
      registers: registers ?? this.registers,
      selectedRegisterId: selectedRegisterId == null
          ? this.selectedRegisterId
          : selectedRegisterId(),
      failure: failure,
    );
  }

  @override
  List<Object?> get props => <Object?>[
    status,
    session,
    registers,
    selectedRegisterId,
    failure,
  ];
}
