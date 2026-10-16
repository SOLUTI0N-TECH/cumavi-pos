import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/cash_movement.dart';
import '../entities/cash_session.dart';
import '../repositories/cash_register_repository.dart';

/// "Entrada" or "Salida" of cash: at least Bs 0.01 and a reason of its
/// kind (change fund only goes in; expenses only go out).
final class RecordCashMovement
    implements UseCase<CashMovement, CashMovementDraft> {
  const RecordCashMovement(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashMovement>> call(CashMovementDraft input) async {
    if (input.amount < 0.01) {
      return const Failed<CashMovement>(
        ValidationFailure(FailureCode.invalidCashMovementAmount),
      );
    }
    if (!CashMovementReason.allowedFor(input.type).contains(input.reason)) {
      return const Failed<CashMovement>(
        ValidationFailure(FailureCode.invalidCashMovementReason),
      );
    }
    final String description = input.description?.trim() ?? '';
    return _repository.recordMovement(
      CashMovementDraft(
        type: input.type,
        amount: (input.amount * 100).roundToDouble() / 100,
        reason: input.reason,
        description: description.isEmpty ? null : description,
        photoPath: input.photoPath,
      ),
    );
  }
}

/// Movements of the open session.
final class GetCashMovements implements UseCase<List<CashMovement>, NoParams> {
  const GetCashMovements(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<List<CashMovement>>> call(NoParams input) =>
      _repository.getMovements();
}

/// A page of the closes history; `null` starts it.
final class GetCashSessionPage implements UseCase<CashSessionPage, String?> {
  const GetCashSessionPage(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashSessionPage>> call(String? cursor) =>
      _repository.getSessionPage(cursor: cursor);
}

final class GetCashSession implements UseCase<CashSession, String> {
  const GetCashSession(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashSession>> call(String id) => _repository.getSession(id);
}
