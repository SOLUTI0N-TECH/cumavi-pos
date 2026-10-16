import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/usecases/use_case.dart';
import '../../../../core/utils/result.dart';
import '../repositories/payment_method_repository.dart';

/// Names of 2 to 40 characters, like the backend.
abstract final class PaymentMethodRules {
  static const int minNameLength = 2;
  static const int maxNameLength = 40;

  static bool isValidName(String name) {
    final int length = name.trim().length;
    return length >= minNameLength && length <= maxNameLength;
  }

  static String? cleanDetails(String? details) {
    final String text = details?.trim() ?? '';
    return text.isEmpty ? null : text;
  }
}

/// The methods to charge with (`false`) or to manage (`true`, also the
/// inactive ones).
final class GetPaymentMethods implements UseCase<List<PaymentMethod>, bool> {
  const GetPaymentMethods(this._repository);

  final PaymentMethodRepository _repository;

  @override
  Future<Result<List<PaymentMethod>>> call(bool includeInactive) =>
      _repository.getMethods(includeInactive: includeInactive);
}

final class CreatePaymentMethod
    implements UseCase<PaymentMethod, PaymentMethodDraft> {
  const CreatePaymentMethod(this._repository);

  final PaymentMethodRepository _repository;

  @override
  Future<Result<PaymentMethod>> call(PaymentMethodDraft input) async {
    if (input.type == PaymentMethodType.cash) {
      return const Failed<PaymentMethod>(
        ValidationFailure(FailureCode.validationFailed),
      );
    }
    if (!PaymentMethodRules.isValidName(input.name)) {
      return const Failed<PaymentMethod>(
        ValidationFailure(FailureCode.paymentMethodNameInvalid),
      );
    }
    return _repository.create(
      PaymentMethodDraft(
        type: input.type,
        name: input.name.trim(),
        showOnline: input.showOnline,
        requiresReference: input.requiresReference,
        details: PaymentMethodRules.cleanDetails(input.details),
      ),
    );
  }
}

typedef PaymentMethodUpdate = ({String id, PaymentMethodChanges changes});

final class UpdatePaymentMethod
    implements UseCase<PaymentMethod, PaymentMethodUpdate> {
  const UpdatePaymentMethod(this._repository);

  final PaymentMethodRepository _repository;

  @override
  Future<Result<PaymentMethod>> call(PaymentMethodUpdate input) async {
    final PaymentMethodChanges changes = input.changes;
    final String? name = changes.name;
    if (name != null && !PaymentMethodRules.isValidName(name)) {
      return const Failed<PaymentMethod>(
        ValidationFailure(FailureCode.paymentMethodNameInvalid),
      );
    }
    final String? Function()? details = changes.details;
    return _repository.update(
      input.id,
      PaymentMethodChanges(
        name: name?.trim(),
        isActive: changes.isActive,
        showOnline: changes.showOnline,
        requiresReference: changes.requiresReference,
        details: details == null
            ? null
            : () => PaymentMethodRules.cleanDetails(details()),
      ),
    );
  }
}

final class ReorderPaymentMethods implements UseCase<void, List<String>> {
  const ReorderPaymentMethods(this._repository);

  final PaymentMethodRepository _repository;

  @override
  Future<Result<void>> call(List<String> input) => _repository.reorder(input);
}

typedef PaymentMethodQr = ({String id, String path});

final class UploadPaymentMethodQr
    implements UseCase<PaymentMethod, PaymentMethodQr> {
  const UploadPaymentMethodQr(this._repository);

  final PaymentMethodRepository _repository;

  @override
  Future<Result<PaymentMethod>> call(PaymentMethodQr input) =>
      _repository.uploadQr(input.id, input.path);
}
