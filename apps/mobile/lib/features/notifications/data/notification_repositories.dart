import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/services/device_info.dart';
import '../../../core/utils/result.dart';
import '../domain/notifications.dart';

/// [NotificationRepository] against `/v1/notifications` (30 per page).
final class RemoteNotificationRepository implements NotificationRepository {
  RemoteNotificationRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  @override
  Future<Result<NotificationPage>> getPage({String? cursor}) =>
      guardApi(() async {
        final Json data = await _client.get(
          '/notifications',
          query: <String, Object?>{'cursor': cursor},
        ) as Json;
        return NotificationPage(
          items: data.list('items').map(notification).toList(),
          unreadCount: data.integerOrNull('unreadCount') ?? 0,
          nextCursor: data.strOrNull('nextCursor'),
        );
      });

  @override
  Future<Result<void>> markRead(String id) =>
      guardApi(() => _client.post('/notifications/$id/read'));

  @override
  Future<Result<void>> markAllRead() =>
      guardApi(() => _client.post('/notifications/read-all'));

  /// `NotificationDto` → [AppNotification].
  static AppNotification notification(Json json) => AppNotification(
    id: json.str('id'),
    type: json.str('type'),
    title: json.str('title'),
    body: json.strOrNull('body') ?? '',
    data: <String, String>{
      for (final MapEntry<String, Object?> entry
          in (json.objOrNull('data') ?? const <String, Object?>{}).entries)
        if (entry.value != null) entry.key: '${entry.value}',
    },
    branchId: json.strOrNull('branchId'),
    readAt: json.dateOrNull('readAt'),
    createdAt: json.date('createdAt'),
  );
}

/// [DeviceRepository] against `PUT /v1/me/devices/:installationId`.
final class RemoteDeviceRepository implements DeviceRepository {
  RemoteDeviceRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  @override
  Future<Result<void>> register(DeviceInfo device, {String? fcmToken}) =>
      guardApi(
        () => _client.put(
          '/me/devices/${device.installationId}',
          body: <String, Object?>{
            'platform': device.platform,
            'appVersion': ?device.appVersion,
            'fcmToken': ?fcmToken,
          },
        ),
      );
}

/// The demo has no backend to tell.
final class NoDeviceRepository implements DeviceRepository {
  const NoDeviceRepository();

  @override
  Future<Result<void>> register(DeviceInfo device, {String? fcmToken}) async =>
      const Success<void>(null);
}

/// The demo inbox: a few notifications about the demo's own data.
final class InMemoryNotificationRepository implements NotificationRepository {
  InMemoryNotificationRepository({
    DateTime Function()? clock,
    Duration? latency,
  }) : _clock = clock ?? DateTime.now,
       // Loaded with the app: no made-up wait.
       _latency = latency ?? Duration.zero {
    final DateTime now = _clock();
    _items.addAll(<AppNotification>[
      AppNotification(
        id: 'notification-1',
        type: 'order.created',
        title: 'Nuevo pedido #1005',
        body: 'Andrés Salazar · Bs 245',
        data: const <String, String>{'orderId': 'order-seed-1005'},
        createdAt: now.subtract(const Duration(minutes: 12)),
      ),
      AppNotification(
        id: 'notification-2',
        type: 'transfer.sent',
        title: 'Transferencia en camino',
        body: 'Miraflores te envió 12 unidades',
        data: const <String, String>{'transferId': 'transfer-seed-1'},
        createdAt: now.subtract(const Duration(hours: 3)),
      ),
      AppNotification(
        id: 'notification-4',
        type: 'stock.low',
        title: 'Stock bajo: Billetera de cuero',
        body: 'Quedan 1 · mínimo 5 · Sopocachi',
        data: const <String, String>{'branchId': 'branch-1'},
        createdAt: now.subtract(const Duration(hours: 6)),
        readAt: now.subtract(const Duration(hours: 5)),
      ),
      AppNotification(
        id: 'notification-3',
        type: 'cash_session.difference',
        title: 'Cierre con diferencia',
        body: 'Caja 1 cerró con un faltante de Bs 20',
        data: const <String, String>{'cashSessionId': 'cash-seed-1'},
        createdAt: now.subtract(const Duration(days: 1)),
        readAt: now.subtract(const Duration(hours: 20)),
      ),
    ]);
  }

  final DateTime Function() _clock;
  final Duration _latency;
  final List<AppNotification> _items = <AppNotification>[];

  @override
  Future<Result<NotificationPage>> getPage({String? cursor}) async {
    if (_latency > Duration.zero) await Future<void>.delayed(_latency);
    return Success<NotificationPage>(
      NotificationPage(
        items: List<AppNotification>.of(_items),
        unreadCount: _items.where((AppNotification n) => n.isUnread).length,
      ),
    );
  }

  @override
  Future<Result<void>> markRead(String id) async {
    for (int i = 0; i < _items.length; i++) {
      if (_items[i].id == id) _items[i] = _items[i].read(_clock());
    }
    return const Success<void>(null);
  }

  @override
  Future<Result<void>> markAllRead() async {
    for (int i = 0; i < _items.length; i++) {
      _items[i] = _items[i].read(_clock());
    }
    return const Success<void>(null);
  }
}
