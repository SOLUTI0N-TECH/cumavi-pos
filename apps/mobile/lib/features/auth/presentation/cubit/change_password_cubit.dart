import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/error/failure.dart';
import '../../../../core/utils/result.dart';
import '../../domain/repositories/auth_repository.dart';
import '../../domain/usecases/account_usecases.dart';

enum ChangePasswordStatus { editing, submitting, success, failure }

final class ChangePasswordState extends Equatable {
  const ChangePasswordState({
    this.status = ChangePasswordStatus.editing,
    this.currentPassword = '',
    this.newPassword = '',
    this.failure,
  });

  final ChangePasswordStatus status;
  final String currentPassword;
  final String newPassword;
  final Failure? failure;

  bool get isSubmitting => status == ChangePasswordStatus.submitting;

  bool get canSubmit =>
      !isSubmitting &&
      currentPassword.isNotEmpty &&
      newPassword.length >= PasswordRules.minLength;

  ChangePasswordState copyWith({
    ChangePasswordStatus? status,
    String? currentPassword,
    String? newPassword,
    Failure? failure,
  }) => ChangePasswordState(
    status: status ?? this.status,
    currentPassword: currentPassword ?? this.currentPassword,
    newPassword: newPassword ?? this.newPassword,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    currentPassword,
    newPassword,
    failure,
  ];
}

/// The forced change after entering with a temporary password.
class ChangePasswordCubit extends Cubit<ChangePasswordState> {
  ChangePasswordCubit(this._changePassword)
    : super(const ChangePasswordState());

  final ChangePassword _changePassword;

  void currentChanged(String value) => emit(
    state.copyWith(
      currentPassword: value,
      status: ChangePasswordStatus.editing,
    ),
  );

  void newChanged(String value) => emit(
    state.copyWith(newPassword: value, status: ChangePasswordStatus.editing),
  );

  Future<void> submit() async {
    if (!state.canSubmit) return;
    emit(state.copyWith(status: ChangePasswordStatus.submitting));
    switch (await _changePassword(
      PasswordChange(
        currentPassword: state.currentPassword,
        newPassword: state.newPassword,
      ),
    )) {
      case Success<void>():
        emit(state.copyWith(status: ChangePasswordStatus.success));
      case Failed<void>(:final failure):
        emit(
          state.copyWith(
            status: ChangePasswordStatus.failure,
            failure: failure,
          ),
        );
    }
  }
}
