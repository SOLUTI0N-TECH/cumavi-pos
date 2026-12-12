import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../entities/cash_close_summary.dart';
import '../repositories/cash_register_repository.dart';

/// The close-drawer report of the open session: the store (the backend, or
/// the demo) adds up its sales and movements and hides the expected cash
/// from who closes blind.
final class GetCashCloseSummary implements UseCase<CashCloseSummary, NoParams> {
  const GetCashCloseSummary(this._repository);

  final CashRegisterRepository _repository;

  @override
  Future<Result<CashCloseSummary>> call(NoParams input) =>
      _repository.getCloseSummary();
}
