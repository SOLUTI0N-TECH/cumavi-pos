import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/business_profile.dart';
import '../entities/user_account.dart';
import '../repositories/auth_repository.dart';
import 'save_business_profile.dart';

/// Password rules of the backend (`PasswordService.assertPolicy`).
abstract final class PasswordRules {
  static const int minLength = 8;

  static Failure? check(String password) {
    if (password.length < minLength) {
      return const ValidationFailure(FailureCode.passwordTooShort);
    }
    if (!RegExp('[A-Za-z]').hasMatch(password) ||
        !RegExp(r'\d').hasMatch(password)) {
      return const ValidationFailure(FailureCode.weakPassword);
    }
    return null;
  }
}

final RegExp _emailPattern = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

/// Step 1 of the registration: name, email and password.
final class RegisterAccount implements UseCase<UserAccount, AccountDraft> {
  const RegisterAccount(this._repository);

  final AuthRepository _repository;

  @override
  Future<Result<UserAccount>> call(AccountDraft input) async {
    if (input.fullName.trim().split(RegExp(r'\s+')).length < 2) {
      return const Failed<UserAccount>(
        ValidationFailure(FailureCode.fullNameRequired),
      );
    }
    if (!_emailPattern.hasMatch(input.email.trim())) {
      return const Failed<UserAccount>(
        ValidationFailure(FailureCode.invalidEmail),
      );
    }
    final String? phone = input.phoneNumber?.replaceAll(RegExp(r'\D'), '');
    if (phone != null && phone.isNotEmpty && phone.length != 8) {
      return const Failed<UserAccount>(
        ValidationFailure(FailureCode.invalidMobileNumber),
      );
    }
    final Failure? password = PasswordRules.check(input.password);
    if (password != null) return Failed<UserAccount>(password);
    return _repository.register(input);
  }
}

/// Steps 3–4: creates the business with its categories and payment methods.
final class RegisterBusiness
    implements UseCase<BusinessProfile, BusinessRegistration> {
  const RegisterBusiness(this._repository);

  final AuthRepository _repository;

  @override
  Future<Result<BusinessProfile>> call(BusinessRegistration input) async {
    final Failure? profile = SaveBusinessProfile.validate(input.profile);
    if (profile != null) return Failed<BusinessProfile>(profile);
    if (input.setup.categoryNames.isEmpty) {
      return const Failed<BusinessProfile>(
        ValidationFailure(FailureCode.salesCategoryRequired),
      );
    }
    if (input.setup.acceptedPaymentMethods.isEmpty) {
      return const Failed<BusinessProfile>(
        ValidationFailure(FailureCode.paymentMethodRequired),
      );
    }
    return _repository.registerBusiness(input);
  }
}

/// Changes the password (the forced change after a temporary one too).
final class ChangePassword implements UseCase<void, PasswordChange> {
  const ChangePassword(this._repository);

  final AuthRepository _repository;

  @override
  Future<Result<void>> call(PasswordChange input) async {
    final Failure? password = PasswordRules.check(input.newPassword);
    if (password != null) return Failed<void>(password);
    return _repository.changePassword(input);
  }
}
