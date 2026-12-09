import 'package:equatable/equatable.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';

/// Someone of the team who can take this phone with their PIN.
final class PinUser extends Equatable {
  const PinUser({
    required this.membershipId,
    required this.name,
    required this.roleName,
    this.isCurrent = false,
  });

  final String membershipId;
  final String name;
  final String roleName;

  /// The person using the phone now.
  final bool isCurrent;

  /// "LC" for Lucía Condori.
  String get initials => name
      .trim()
      .split(RegExp(r'\s+'))
      .where((String part) => part.isNotEmpty)
      .take(2)
      .map((String part) => part[0].toUpperCase())
      .join();

  @override
  List<Object?> get props => <Object?>[membershipId, name, roleName, isCurrent];
}

/// The backend's PIN rules (`members/pin-rules.ts`): 4 to 6 digits, not all
/// the same nor a ladder (1234, 9876).
abstract final class PinRules {
  static const int minLength = 4;
  static const int maxLength = 6;

  static bool isAcceptable(String pin) {
    if (!RegExp(r'^\d{4,6}$').hasMatch(pin)) return false;
    final List<int> digits = pin.codeUnits.map((int c) => c - 48).toList();
    final Set<int> steps = <int>{
      for (int i = 1; i < digits.length; i++) digits[i] - digits[i - 1],
    };
    if (steps.length != 1) return true;
    return !<int>{0, 1, -1}.contains(steps.single);
  }
}

/// Quick user switch on a shared phone (docs/modulos/usuarios.md USR-R6).
abstract interface class QuickSwitchRepository {
  /// Active members with a PIN who work in the active branch.
  Future<Result<List<PinUser>>> users();

  /// Signs [membershipId] in on this phone instead of the current user.
  /// `invalidPin` (with `attemptsLeft`), `pinLocked` (with
  /// `retryAfterSeconds`).
  Future<Result<void>> switchTo(String membershipId, String pin);

  /// Sets or changes the PIN of the signed-in user in the active business.
  /// `currentPasswordInvalid`, `weakPin`.
  Future<Result<void>> setPin({
    required String pin,
    required String currentPassword,
  });
}

final class GetPinUsers implements UseCase<List<PinUser>, NoParams> {
  const GetPinUsers(this._repository);

  final QuickSwitchRepository _repository;

  @override
  Future<Result<List<PinUser>>> call(NoParams input) => _repository.users();
}

typedef PinSwitch = ({String membershipId, String pin});

final class SwitchUser implements UseCase<void, PinSwitch> {
  const SwitchUser(this._repository);

  final QuickSwitchRepository _repository;

  @override
  Future<Result<void>> call(PinSwitch input) =>
      _repository.switchTo(input.membershipId, input.pin);
}

typedef PinChange = ({String pin, String confirmation, String currentPassword});

/// "Mi PIN": the same PIN twice, not a simple one, and the password.
final class SetPin implements UseCase<void, PinChange> {
  const SetPin(this._repository);

  final QuickSwitchRepository _repository;

  @override
  Future<Result<void>> call(PinChange input) async {
    if (!PinRules.isAcceptable(input.pin)) {
      return const Failed<void>(ValidationFailure(FailureCode.weakPin));
    }
    if (input.pin != input.confirmation) {
      return const Failed<void>(ValidationFailure(FailureCode.pinMismatch));
    }
    if (input.currentPassword.isEmpty) {
      return const Failed<void>(
        ValidationFailure(FailureCode.currentPasswordInvalid),
      );
    }
    return _repository.setPin(
      pin: input.pin,
      currentPassword: input.currentPassword,
    );
  }
}
