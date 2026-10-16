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
    bool Function()? allowSaleWithoutSession,
  }) : _salesRepository = salesRepository,
       _cashRegisterRepository = cashRegisterRepository,
       _clock = clock ?? DateTime.now,
       _allowSaleWithoutSession = allowSaleWithoutSession ?? (() => false);

  final SalesRepository _salesRepository;
  final CashRegisterRepository _cashRegisterRepository;
  final DateTime Function() _clock;

  /// The business lets sell with no drawer open (`allowSaleWithoutSession`).
  final bool Function() _allowSaleWithoutSession;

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
    final bool open = session != null && session.isOpen;
    if (!open && !_allowSaleWithoutSession()) {
      return const Failed<Sale>(
        ConflictFailure(FailureCode.cashSessionRequired),
      );
    }

    // Without a drawer the sale counts for no register.
    return _salesRepository.registerSale(
      input.copyWith(cashSessionId: open ? session.id : null, soldAt: _clock()),
    );
  }
}
