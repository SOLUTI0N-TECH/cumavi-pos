import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../domain/activity.dart';

/// [ActivityRepository] against `GET /v1/audit-logs`.
final class RemoteActivityRepository implements ActivityRepository {
  const RemoteActivityRepository(this._client);

  static const int pageSize = 30;

  final ApiClient _client;

  @override
  Future<Result<ActivityPage>> list({
    ActivityFilter filter = ActivityFilter.all,
    String? cursor,
  }) => guardApi(() async {
    final Json data = await _client.get(
      '/audit-logs',
      query: <String, Object?>{
        'limit': pageSize,
        if (filter.actions.isNotEmpty) 'action': filter.actions.join(','),
        'cursor': ?cursor,
      },
    ) as Json;
    return ActivityPage(
      items: <ActivityEntry>[
        for (final Json item in jsonList(data['items'])) entry(item),
      ],
      nextCursor: data.strOrNull('nextCursor'),
    );
  });

  static ActivityEntry entry(Json json) => ActivityEntry(
    id: json.str('id'),
    action: json.str('action'),
    entity: json.str('entity'),
    entityId: json.strOrNull('entityId'),
    data: json.objOrNull('data') ?? const <String, Object?>{},
    userName: json.objOrNull('user')?.strOrNull('name'),
    createdAt: json.date('createdAt'),
  );
}

/// The demo's log: what a week of the demo store could leave behind.
final class InMemoryActivityRepository implements ActivityRepository {
  InMemoryActivityRepository({Duration? latency, DateTime Function()? now})
    : _latency = latency ?? const Duration(milliseconds: 220),
      _now = now ?? DateTime.now;

  final Duration _latency;
  final DateTime Function() _now;

  late final List<ActivityEntry> _entries = _seed(_now());

  @override
  Future<Result<ActivityPage>> list({
    ActivityFilter filter = ActivityFilter.all,
    String? cursor,
  }) async {
    await Future<void>.delayed(_latency);
    return Success<ActivityPage>(
      ActivityPage(
        items: <ActivityEntry>[
          for (final ActivityEntry entry in _entries)
            if (filter.matches(entry.action)) entry,
        ],
      ),
    );
  }

  static List<ActivityEntry> _seed(DateTime now) {
    ActivityEntry at(
      int index,
      Duration ago,
      String action,
      String entity,
      String? user, [
      Map<String, Object?> data = const <String, Object?>{},
    ]) => ActivityEntry(
      id: 'activity-$index',
      action: action,
      entity: entity,
      entityId: '$entity-$index',
      data: data,
      userName: user,
      createdAt: now.subtract(ago),
    );

    const String carla = 'Carla Mamani';
    const String jorge = 'Jorge Quispe';
    const String lucia = 'Lucía Condori';
    return <ActivityEntry>[
      at(
        1,
        const Duration(minutes: 12),
        'auth.pin_switch',
        'membership',
        lucia,
      ),
      at(2, const Duration(minutes: 40), 'auth.pin_failed', 'membership', null),
      at(
        3,
        const Duration(hours: 2),
        'sale.cancelled',
        'sale',
        jorge,
        <String, Object?>{
          'number': 42,
          'total': 450,
          'reason': 'Cobró dos veces',
        },
      ),
      at(
        4,
        const Duration(hours: 3),
        'stock.adjusted',
        'variant',
        jorge,
        <String, Object?>{'reason': 'Dañado', 'quantity': -1},
      ),
      at(
        5,
        const Duration(days: 1, hours: 2),
        'cash_session.closed_with_difference',
        'cash_session',
        lucia,
        <String, Object?>{'difference': -10},
      ),
      at(
        6,
        const Duration(days: 1, hours: 5),
        'role.updated',
        'role',
        carla,
        <String, Object?>{
          'name': 'Cajero / Vendedor',
          'added': <String>['sale.discount'],
          'removed': <String>[],
        },
      ),
      at(
        7,
        const Duration(days: 2, hours: 1),
        'product.price_changed',
        'product',
        carla,
        <String, Object?>{'from': 420, 'to': 450},
      ),
      at(
        8,
        const Duration(days: 3),
        'member.created',
        'membership',
        carla,
        <String, Object?>{'email': 'lucia@illimani.bo'},
      ),
      at(
        9,
        const Duration(days: 4),
        'customer.deleted',
        'customer',
        carla,
        <String, Object?>{'name': 'Pedro Rojas'},
      ),
    ];
  }
}
