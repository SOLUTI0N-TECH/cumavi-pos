import 'package:equatable/equatable.dart';

import '../../../../core/error/failure.dart';

enum SignInStatus { editing, submitting, success, failure }

/// Email + password sign-in form.
final class SignInState extends Equatable {
  const SignInState({
    this.status = SignInStatus.editing,
    this.email = '',
    this.password = '',
    this.failure,
  });

  final SignInStatus status;
  final String email;
  final String password;
  final Failure? failure;

  bool get isSubmitting => status == SignInStatus.submitting;

  bool get canSubmit =>
      !isSubmitting && email.contains('@') && password.isNotEmpty;

  SignInState copyWith({
    SignInStatus? status,
    String? email,
    String? password,
    Failure? failure,
  }) {
    return SignInState(
      status: status ?? this.status,
      email: email ?? this.email,
      password: password ?? this.password,
      failure: failure,
    );
  }

  @override
  List<Object?> get props => <Object?>[status, email, password, failure];
}
