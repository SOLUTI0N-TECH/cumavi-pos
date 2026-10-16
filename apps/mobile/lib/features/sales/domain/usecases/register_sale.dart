import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../../../cash_register/domain/entities/cash_session.dart';
import '../../../cash_register/domain/repositories/cash_register_repository.dart';
import '../entities/sale.dart';
import '../entities/sale_draft.dart';
import '../repositories/sales_repository.dart';
import 'payment_rules.dart';

/// Registers a sale in the open drawer session. Its payments must add up to
/// the total; the store (the backend, or the demo) takes the sold units out
/// of the stock and numbers it.
final class RegisterSale implements UseCase<Sale, SaleDraft> {
  RegisterSale({
    required SalesRepository salesRepository,
    required CashRegisterRepository cashRegisterRepository,
    DateTime Function()? clock,
  }) : _salesRepository = salesRepository,
       _cashRegisterRepository = cashRegisterRepository,
       _clock = clock ?? DateTime.now;

  final SalesRepository _salesRepository;
  final CashRegisterRepository _cashRegisterRepository;
  final DateTime Function() _clock;

  @override
  Future<Result<Sale>> call(SaleDraft input) async {
    if (input.cart.isEmpty) {
      return const Failed<Sale>(ValidationFailure(FailureCode.emptyCart));
    }
    final Failure? payments = PaymentRules.validate(
      input.cart.total,
      input.payments,
    );
    if (payments != null) return Failed<Sale>(payments);

    final CashSession? session;
    switch (await _cashRegisterRepository.getCurrentSession()) {
      case Failed<CashSession?>(:final Failure failure):
        return Failed<Sale>(failure);
      case Success<CashSession?>(:final CashSession? value):
        session = value;
    }
    if (session == null || !session.isOpen) {
      return const Failed<Sale>(
        ConflictFailure(FailureCode.cashSessionRequired),
      );
    }

    return _salesRepository.registerSale(
      input.copyWith(cashSessionId: session.id, soldAt: _clock()),
    );
  }
}
