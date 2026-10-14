import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../../core/utils/result.dart';
import '../../domain/entities/user_account.dart';
import '../../domain/repositories/auth_repository.dart';
import '../../domain/usecases/sign_in_with_email.dart';
import 'sign_in_state.dart';

/// Sign-in form: email and password (no third-party accounts).
class SignInCubit extends Cubit<SignInState> {
  SignInCubit({required SignInWithEmail signInWithEmail})
    : _signInWithEmail = signInWithEmail,
      super(const SignInState());

  final SignInWithEmail _signInWithEmail;

  void emailChanged(String email) =>
      emit(state.copyWith(email: email, status: SignInStatus.editing));

  void passwordChanged(String password) =>
      emit(state.copyWith(password: password, status: SignInStatus.editing));

  Future<void> signInWithEmail() async {
    emit(state.copyWith(status: SignInStatus.submitting));
    switch (await _signInWithEmail(
      EmailCredentials(email: state.email, password: state.password),
    )) {
      case Success<UserAccount>():
        emit(state.copyWith(status: SignInStatus.success));
      case Failed<UserAccount>(:final failure):
        emit(state.copyWith(status: SignInStatus.failure, failure: failure));
    }
  }
}
