import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/cash_register.dart';
import '../entities/cash_session.dart';
import '../repositories/cash_register_repository.dart';

/// Names of 2 to 40 characters, like the backend.
abstract final class CashRegisterRules {
  static bool isValidName(String name) {
    final int length = name.trim().length;
    return length >= 2 && length <= 40;
  }
}

/// The registers of the active branch and the one this device works with.
typedef CashRegisterChoice = ({
  List<CashRegister> registers,
  String? selectedId,
});

/// Registers of the active branch.
final class GetCashRegisters implements UseCase<CashRegisterChoice, NoParams> {
  const GetCashRegisters(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashRegisterChoice>> call(NoParams input) async =>
      switch (await _repository.getRegisters()) {
        Success<List<CashRegister>>(:final List<CashRegister> value) =>
          Success<CashRegisterChoice>((
            registers: value,
            selectedId: _repository.selectedRegisterId,
          )),
        Failed<List<CashRegister>>(:final Failure failure) =>
          Failed<CashRegisterChoice>(failure),
      };
}

/// Works with another register (`null` to choose again) and returns its
/// open session, if it has one.
final class SelectCashRegister implements UseCase<CashSession?, String?> {
  const SelectCashRegister(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashSession?>> call(String? input) async {
    _repository.selectRegister(input);
    if (input == null) return const Success<CashSession?>(null);
    return _repository.getCurrentSession();
  }
}

final class CreateCashRegister implements UseCase<CashRegister, String> {
  const CreateCashRegister(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashRegister>> call(String input) async {
    if (!CashRegisterRules.isValidName(input)) {
      return const Failed<CashRegister>(
        ValidationFailure(FailureCode.cashRegisterNameInvalid),
      );
    }
    return _repository.createRegister(input.trim());
  }
}

typedef CashRegisterUpdate = ({String id, String? name, bool? isActive});

final class UpdateCashRegister
    implements UseCase<CashRegister, CashRegisterUpdate> {
  const UpdateCashRegister(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashRegister>> call(CashRegisterUpdate input) async {
    final String? name = input.name;
    if (name != null && !CashRegisterRules.isValidName(name)) {
      return const Failed<CashRegister>(
        ValidationFailure(FailureCode.cashRegisterNameInvalid),
      );
    }
    return _repository.updateRegister(
      input.id,
      name: name?.trim(),
      isActive: input.isActive,
    );
  }
}
