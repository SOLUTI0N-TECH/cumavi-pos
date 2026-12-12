import 'package:equatable/equatable.dart';

import '../../../core/services/device_info.dart';
import '../../../core/services/push_service.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';

/// Something the business wants the user to see (`notifications`): a new
/// order, a drawer that closed with a difference, a transfer on its way.
final class AppNotification extends Equatable {
  const AppNotification({
    required this.id,
    required this.type,
    required this.title,
    required this.body,
    required this.createdAt,
    this.data = const <String, String>{},
    this.branchId,
    this.readAt,
  });

  final String id;

  /// `order.created`, `cash_session.difference`, `transfer.sent`.
  final String type;
  final String title;
  final String body;

  /// `{orderId}`, `{cashSessionId}` or `{transferId}`.
  final Map<String, String> data;
  final String? branchId;
  final DateTime? readAt;
  final DateTime createdAt;

  bool get isUnread => readAt == null;

  /// Where tapping it leads.
  NotificationTarget? get target => NotificationTarget.of(type, data);

  AppNotification read(DateTime at) => AppNotification(
    id: id,
    type: type,
    title: title,
    body: body,
    createdAt: createdAt,
    data: data,
    branchId: branchId,
    readAt: readAt ?? at,
  );

  @override
  List<Object?> get props => <Object?>[
    id,
    type,
    title,
    body,
    data,
    branchId,
    readAt,
    createdAt,
  ];
}

/// What a notification (or a tapped push) is about.
sealed class NotificationTarget extends Equatable {
  const NotificationTarget(this.id);

  final String id;

  /// From the `type` and `data` the backend sends, or `null` when the app
  /// has nothing to open for it.
  static NotificationTarget? of(String type, Map<String, String> data) =>
      switch ((type, data)) {
        ('order.created', {'orderId': final String id}) => OrderTarget(id),
        ('cash_session.difference', {'cashSessionId': final String id}) =>
          CashSessionTarget(id),
        ('transfer.sent', {'transferId': final String id}) => TransferTarget(
          id,
        ),
        ('purchase.received', {'purchaseOrderId': final String id}) =>
          PurchaseTarget(id),
        ('stock.low', {'branchId': final String id}) => LowStockTarget(id),
        _ => null,
      };

  @override
  List<Object?> get props => <Object?>[id];
}

final class OrderTarget extends NotificationTarget {
  const OrderTarget(super.id);
}

final class CashSessionTarget extends NotificationTarget {
  const CashSessionTarget(super.id);
}

final class TransferTarget extends NotificationTarget {
  const TransferTarget(super.id);
}

/// A purchase order whose goods arrived.
final class PurchaseTarget extends NotificationTarget {
  const PurchaseTarget(super.id);
}

/// Products of a branch (the [id]) that reached their minimum: opens
/// "Reponer stock".
final class LowStockTarget extends NotificationTarget {
  const LowStockTarget(super.id);
}

/// A page of the inbox, newest first.
final class NotificationPage extends Equatable {
  const NotificationPage({
    required this.items,
    required this.unreadCount,
    this.nextCursor,
  });

  final List<AppNotification> items;

  /// Of the whole inbox, not only this page.
  final int unreadCount;
  final String? nextCursor;

  bool get hasMore => nextCursor != null;

  @override
  List<Object?> get props => <Object?>[items, unreadCount, nextCursor];
}

/// The user's inbox in the active business (`/v1/notifications`).
abstract interface class NotificationRepository {
  Future<Result<NotificationPage>> getPage({String? cursor});

  Future<Result<void>> markRead(String id);

  Future<Result<void>> markAllRead();
}

/// This installation in the backend (`PUT /me/devices/:installationId`).
abstract interface class DeviceRepository {
  Future<Result<void>> register(DeviceInfo device, {String? fcmToken});
}

final class GetNotifications implements UseCase<NotificationPage, String?> {
  const GetNotifications(this._repository);

  final NotificationRepository _repository;

  /// [input] is the cursor of the page; `null` for the first one.
  @override
  Future<Result<NotificationPage>> call(String? input) =>
      _repository.getPage(cursor: input);
}

final class MarkNotificationRead implements UseCase<void, String> {
  const MarkNotificationRead(this._repository);

  final NotificationRepository _repository;

  @override
  Future<Result<void>> call(String input) => _repository.markRead(input);
}

final class MarkAllNotificationsRead implements UseCase<void, NoParams> {
  const MarkAllNotificationsRead(this._repository);

  final NotificationRepository _repository;

  @override
  Future<Result<void>> call(NoParams input) => _repository.markAllRead();
}

/// Tells the backend this installation's push token, so the notifications
/// reach it. Without push there is nothing to send.
final class SyncDevice implements UseCase<void, NoParams> {
  const SyncDevice({
    required DeviceRepository repository,
    required DeviceInfoProvider deviceInfo,
    required PushService push,
  }) : _repository = repository,
       _deviceInfo = deviceInfo,
       _push = push;

  final DeviceRepository _repository;
  final DeviceInfoProvider _deviceInfo;
  final PushService _push;

  @override
  Future<Result<void>> call(NoParams input) async {
    final String? token = await _push.token();
    if (token == null) return const Success<void>(null);
    return _repository.register(await _deviceInfo.current(), fcmToken: token);
  }
}
