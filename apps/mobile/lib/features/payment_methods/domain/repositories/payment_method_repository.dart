import '../../../../core/domain/payment_method.dart';
import '../../../../core/utils/result.dart';

/// A new method; cash is never created, every business already has it.
final class PaymentMethodDraft {
  const PaymentMethodDraft({
    required this.type,
    required this.name,
    this.showOnline = true,
    this.requiresReference = false,
    this.details,
  });

  final PaymentMethodType type;
  final String name;
  final bool showOnline;
  final bool requiresReference;
  final String? details;
}

/// What changes of a method; `null` fields stay as they are.
final class PaymentMethodChanges {
  const PaymentMethodChanges({
    this.name,
    this.isActive,
    this.showOnline,
    this.requiresReference,
    this.details,
  });

  final String? name;
  final bool? isActive;
  final bool? showOnline;
  final bool? requiresReference;

  /// `() => null` clears them.
  final String? Function()? details;
}

/// The business's payment methods: in memory for the demo, the backend's
/// `/v1/payment-methods` otherwise.
abstract interface class PaymentMethodRepository {
  /// In their order; only the active ones unless [includeInactive].
  Future<Result<List<PaymentMethod>>> getMethods({
    bool includeInactive = false,
  });

  Future<Result<PaymentMethod>> create(PaymentMethodDraft draft);

  /// `paymentMethodRequired` when it would turn off the last active one.
  Future<Result<PaymentMethod>> update(String id, PaymentMethodChanges changes);

  /// [ids] are every active method, in the new order.
  Future<Result<void>> reorder(List<String> ids);

  /// The QR image customers scan, from a local photo.
  Future<Result<PaymentMethod>> uploadQr(String id, String path);
}
