import '../../../core/domain/payment_method.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../domain/repositories/payment_method_repository.dart';

/// [PaymentMethodRepository] against `/v1/payment-methods` (business-wide,
/// no branch).
final class RemotePaymentMethodRepository implements PaymentMethodRepository {
  RemotePaymentMethodRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  @override
  Future<Result<List<PaymentMethod>>> getMethods({
    bool includeInactive = false,
  }) => guardApi(() async {
    final Object? data = await _client.get(
      '/payment-methods',
      query: <String, Object?>{'includeInactive': includeInactive.toString()},
    );
    return <PaymentMethod>[
      for (final Json item in jsonList(data)) method(item),
    ];
  });

  @override
  Future<Result<PaymentMethod>> create(PaymentMethodDraft draft) =>
      guardApi(() async {
        final Json data = await _client.post(
          '/payment-methods',
          body: <String, Object?>{
            'type': draft.type.apiName,
            'name': draft.name,
            'showOnline': draft.showOnline,
            'requiresReference': draft.requiresReference,
            'details': draft.details,
          },
        ) as Json;
        return method(data);
      });

  @override
  Future<Result<PaymentMethod>> update(
    String id,
    PaymentMethodChanges changes,
  ) => guardApi(() async {
    final String? Function()? details = changes.details;
    final Json data = await _client.patch(
      '/payment-methods/$id',
      body: <String, Object?>{
        'name': ?changes.name,
        'isActive': ?changes.isActive,
        'showOnline': ?changes.showOnline,
        'requiresReference': ?changes.requiresReference,
        if (details != null) 'details': details(),
      },
    ) as Json;
    return method(data);
  });

  @override
  Future<Result<void>> reorder(List<String> ids) => guardApi(
    () => _client.put(
      '/payment-methods/order',
      body: <String, Object?>{'ids': ids},
    ),
  );

  @override
  Future<Result<PaymentMethod>> uploadQr(String id, String path) =>
      guardApi(() async {
        final Json data = await _client.upload(
          '/payment-methods/$id/qr',
          filePath: path,
        ) as Json;
        return method(data);
      });

  /// `PaymentMethodDto` → [PaymentMethod]; unknown types read as `other`.
  static PaymentMethod method(Json json) => PaymentMethod(
    id: json.str('id'),
    name: json.str('name'),
    type: typeOf(json.str('type')),
    isActive: json['isActive'] != false,
    showOnline: json.flag('showOnline'),
    requiresReference: json.flag('requiresReference'),
    details: json.strOrNull('details'),
    qrUrl: json.strOrNull('qrUrl'),
    sortOrder: json.integerOrNull('sortOrder') ?? 0,
  );

  static PaymentMethodType typeOf(String type) =>
      PaymentMethodType.values.asNameMap()[type] ?? PaymentMethodType.other;
}
