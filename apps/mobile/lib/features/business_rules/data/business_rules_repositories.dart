import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../domain/business_rules.dart';

/// The demo business's rules, kept in memory.
final class InMemoryBusinessRulesRepository implements BusinessRulesRepository {
  InMemoryBusinessRulesRepository({Duration? latency})
    : _latency = latency ?? const Duration(milliseconds: 150) {
    _current.apply();
  }

  final Duration _latency;
  BusinessRules _current = BusinessRules.defaults;

  @override
  BusinessRules get current => _current;

  @override
  Future<Result<BusinessRules>> load() async {
    await Future<void>.delayed(_latency);
    return Success<BusinessRules>(_current);
  }

  @override
  Future<Result<BusinessRules>> save(BusinessRules rules) async {
    await Future<void>.delayed(_latency);
    _current = rules..apply();
    return Success<BusinessRules>(rules);
  }
}

/// [BusinessRulesRepository] against `/v1/business/settings`.
final class RemoteBusinessRulesRepository implements BusinessRulesRepository {
  RemoteBusinessRulesRepository({required ApiClient client})
    : _client = client {
    _current.apply();
  }

  final ApiClient _client;
  BusinessRules _current = BusinessRules.defaults;

  @override
  BusinessRules get current => _current;

  @override
  Future<Result<BusinessRules>> load() => guardApi(() async {
    final Json data = await _client.get('/business/settings') as Json;
    return _keep(rules(data));
  });

  @override
  Future<Result<BusinessRules>> save(BusinessRules rules) => guardApi(() async {
    final Json data = await _client.patch(
      '/business/settings',
      body: <String, Object?>{
        'costUpdateMode': rules.costUpdateMode.name,
        'returnWindowDays': rules.returnWindowDays,
        'lowStockThreshold': rules.lowStockThreshold,
        'allowSaleWithoutSession': rules.allowSaleWithoutSession,
      },
    ) as Json;
    return _keep(RemoteBusinessRulesRepository.rules(data));
  });

  BusinessRules _keep(BusinessRules rules) {
    _current = rules..apply();
    return rules;
  }

  /// `BusinessSettingsDto` → [BusinessRules]; missing fields keep their
  /// default.
  static BusinessRules rules(Json json) => BusinessRules(
    costUpdateMode:
        CostUpdateMode.values.asNameMap()[json.strOrNull('costUpdateMode')] ??
        CostUpdateMode.last,
    returnWindowDays:
        json.integerOrNull('returnWindowDays') ??
        BusinessRules.defaults.returnWindowDays,
    lowStockThreshold:
        json.integerOrNull('lowStockThreshold') ??
        BusinessRules.defaults.lowStockThreshold,
    allowSaleWithoutSession: json.flag('allowSaleWithoutSession'),
  );
}
