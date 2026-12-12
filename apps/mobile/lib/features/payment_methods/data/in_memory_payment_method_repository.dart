import '../../../core/domain/payment_method.dart';
import '../../../core/error/exceptions.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/utils/result.dart';
import '../../../core/utils/text_normalizer.dart';
import '../domain/repositories/payment_method_repository.dart';

/// The demo business's methods, kept in memory with the backend's rules:
/// unique names, cash cannot be created and one method stays active.
final class InMemoryPaymentMethodRepository implements PaymentMethodRepository {
  InMemoryPaymentMethodRepository({Duration? latency})
    : _latency = latency ?? const Duration(milliseconds: 200);

  final Duration _latency;
  final List<PaymentMethod> _methods = List<PaymentMethod>.of(
    DemoPaymentMethods.all,
  );
  int _sequence = 0;

  @override
  Future<Result<List<PaymentMethod>>> getMethods({
    bool includeInactive = false,
  }) async {
    await Future<void>.delayed(_latency);
    return Success<List<PaymentMethod>>(<PaymentMethod>[
      for (final PaymentMethod method in _sorted())
        if (includeInactive || method.isActive) method,
    ]);
  }

  @override
  Future<Result<PaymentMethod>> create(PaymentMethodDraft draft) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        _checkName(draft.name);
        final PaymentMethod method = PaymentMethod(
          id: 'pm-${++_sequence}-${DateTime.now().microsecondsSinceEpoch}',
          name: draft.name,
          type: draft.type,
          showOnline: draft.showOnline,
          requiresReference: draft.requiresReference,
          details: draft.details,
          sortOrder:
              _methods.fold(0, (int top, PaymentMethod m) {
                return m.sortOrder > top ? m.sortOrder : top;
              }) +
              1,
        );
        _methods.add(method);
        return method;
      });

  @override
  Future<Result<PaymentMethod>> update(
    String id,
    PaymentMethodChanges changes,
  ) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final PaymentMethod current = _find(id);
    if (changes.name case final String name) _checkName(name, except: id);
    if (changes.isActive == false &&
        current.isActive &&
        _methods.where((PaymentMethod m) => m.isActive).length == 1) {
      throw const DataSourceException(FailureCode.paymentMethodRequired);
    }
    return _replace(
      current.copyWith(
        name: changes.name,
        isActive: changes.isActive,
        showOnline: changes.showOnline,
        requiresReference: changes.requiresReference,
        details: changes.details,
      ),
    );
  });

  @override
  Future<Result<void>> reorder(List<String> ids) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final Set<String> active = <String>{
      for (final PaymentMethod m in _methods)
        if (m.isActive) m.id,
    };
    if (ids.length != active.length || !active.containsAll(ids)) {
      throw const DataSourceException(FailureCode.validationFailed);
    }
    for (int i = 0; i < ids.length; i++) {
      _replace(_find(ids[i]).copyWith(sortOrder: i));
    }
    // Inactive ones go after the active.
    int next = ids.length;
    for (final PaymentMethod method in _sorted()) {
      if (!method.isActive) _replace(method.copyWith(sortOrder: next++));
    }
  });

  /// The demo shows the photo itself.
  @override
  Future<Result<PaymentMethod>> uploadQr(String id, String path) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        return _replace(_find(id).copyWith(qrUrl: () => path));
      });

  List<PaymentMethod> _sorted() =>
      List<PaymentMethod>.of(_methods)
        ..sort((PaymentMethod a, PaymentMethod b) {
          final int order = a.sortOrder.compareTo(b.sortOrder);
          return order != 0 ? order : a.name.compareTo(b.name);
        });

  PaymentMethod _find(String id) => _methods.firstWhere(
    (PaymentMethod method) => method.id == id,
    orElse: () =>
        throw const DataSourceException(FailureCode.paymentMethodNotFound),
  );

  void _checkName(String name, {String? except}) {
    final String normalized = TextNormalizer.normalize(name);
    if (_methods.any(
      (PaymentMethod m) =>
          m.id != except && TextNormalizer.normalize(m.name) == normalized,
    )) {
      throw const DataSourceException(FailureCode.paymentMethodNameTaken);
    }
  }

  PaymentMethod _replace(PaymentMethod method) {
    _methods[_methods.indexWhere((PaymentMethod m) => m.id == method.id)] =
        method;
    return method;
  }
}
