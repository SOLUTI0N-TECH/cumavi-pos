import '../../../../core/error/failure.dart';
import '../entities/sale_payment.dart';

/// The payments of a sale, checked like the backend does (`VEN-R4`). A
/// failing payment carries its position in `detail`.
abstract final class PaymentRules {
  static const double _cent = 0.005;

  static Failure? validate(double total, List<SalePayment> payments) {
    if (payments.isEmpty) {
      return const ValidationFailure(FailureCode.paymentsMismatch);
    }
    for (int i = 0; i < payments.length; i++) {
      final SalePayment payment = payments[i];
      final String index = '$i';
      if (payment.amount < 0.01) {
        return ValidationFailure(FailureCode.validationFailed, detail: index);
      }
      if (payment.method.requiresReference &&
          (payment.reference?.trim() ?? '').isEmpty) {
        return ValidationFailure(
          FailureCode.paymentReferenceRequired,
          detail: index,
        );
      }
      final double? tendered = payment.tendered;
      if (tendered != null && tendered + _cent < payment.amount) {
        return ValidationFailure(
          FailureCode.insufficientPayment,
          detail: index,
        );
      }
      if (tendered != null &&
          !payment.method.isCash &&
          tendered > payment.amount + _cent) {
        return ValidationFailure(FailureCode.changeOnNonCash, detail: index);
      }
    }
    final double paid = payments.fold(
      0,
      (double sum, SalePayment payment) => sum + payment.amount,
    );
    if ((paid - total).abs() > _cent) {
      return const ValidationFailure(FailureCode.paymentsMismatch);
    }
    return null;
  }
}
