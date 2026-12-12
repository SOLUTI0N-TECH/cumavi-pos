import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../domain/quick_switch.dart';

enum QuickSwitchStatus { loading, ready, failure }

final class QuickSwitchState extends Equatable {
  const QuickSwitchState({
    this.status = QuickSwitchStatus.loading,
    this.users = const <PinUser>[],
    this.selected,
    this.pin = '',
    this.isBusy = false,
    this.failure,
    this.switched = false,
  });

  final QuickSwitchStatus status;
  final List<PinUser> users;

  /// Who is typing their PIN; `null` shows the list.
  final PinUser? selected;
  final String pin;
  final bool isBusy;

  /// Of the list, or of the last PIN (`invalidPin`, `pinLocked`).
  final Failure? failure;

  /// The phone is theirs now.
  final bool switched;

  bool get canSubmit =>
      selected != null && !isBusy && pin.length >= PinRules.minLength;

  QuickSwitchState copyWith({
    QuickSwitchStatus? status,
    List<PinUser>? users,
    PinUser? Function()? selected,
    String? pin,
    bool? isBusy,
    Failure? Function()? failure,
    bool? switched,
  }) => QuickSwitchState(
    status: status ?? this.status,
    users: users ?? this.users,
    selected: selected == null ? this.selected : selected(),
    pin: pin ?? this.pin,
    isBusy: isBusy ?? this.isBusy,
    failure: failure == null ? this.failure : failure(),
    switched: switched ?? this.switched,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    users,
    selected,
    pin,
    isBusy,
    failure,
    switched,
  ];
}

/// "¿Quién usa el celular?": pick a person, type their PIN.
class QuickSwitchCubit extends Cubit<QuickSwitchState> {
  QuickSwitchCubit({
    required GetPinUsers getPinUsers,
    required SwitchUser switchUser,
  }) : _getPinUsers = getPinUsers,
       _switchUser = switchUser,
       super(const QuickSwitchState());

  final GetPinUsers _getPinUsers;
  final SwitchUser _switchUser;

  Future<void> load() async {
    emit(state.copyWith(status: QuickSwitchStatus.loading));
    final Result<List<PinUser>> result = await _getPinUsers(const NoParams());
    if (isClosed) return;
    switch (result) {
      case Success<List<PinUser>>(:final List<PinUser> value):
        emit(
          state.copyWith(
            status: QuickSwitchStatus.ready,
            users: value,
            failure: () => null,
          ),
        );
      case Failed<List<PinUser>>(:final Failure failure):
        emit(
          state.copyWith(
            status: QuickSwitchStatus.failure,
            failure: () => failure,
          ),
        );
    }
  }

  void select(PinUser user) =>
      emit(state.copyWith(selected: () => user, pin: '', failure: () => null));

  /// Back to the list.
  void unselect() =>
      emit(state.copyWith(selected: () => null, pin: '', failure: () => null));

  void typeDigit(int digit) {
    if (state.isBusy || state.pin.length >= PinRules.maxLength) return;
    emit(state.copyWith(pin: '${state.pin}$digit', failure: () => null));
  }

  void erase() {
    if (state.isBusy || state.pin.isEmpty) return;
    emit(state.copyWith(pin: state.pin.substring(0, state.pin.length - 1)));
  }

  Future<void> submit() async {
    final PinUser? user = state.selected;
    if (user == null || !state.canSubmit) return;
    emit(state.copyWith(isBusy: true, failure: () => null));
    final Result<void> result = await _switchUser((
      membershipId: user.membershipId,
      pin: state.pin,
    ));
    if (isClosed) return;
    if (result case Failed<void>(:final Failure failure)) {
      emit(state.copyWith(isBusy: false, pin: '', failure: () => failure));
      return;
    }
    emit(state.copyWith(isBusy: false, switched: true));
  }
}
