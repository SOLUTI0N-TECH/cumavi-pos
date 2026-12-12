import 'dart:async';

import 'package:equatable/equatable.dart';
import 'package:firebase_core/firebase_core.dart';
import 'package:firebase_messaging/firebase_messaging.dart';

import '../config/firebase_config.dart';

/// A push notification the user tapped: what it is about and where.
final class PushTap extends Equatable {
  const PushTap({required this.type, this.businessId, this.data = const {}});

  /// The FCM `data` of the backend: `{type, businessId, orderId…}`.
  factory PushTap.fromData(Map<String, Object?> data) => PushTap(
    type: '${data['type'] ?? ''}',
    businessId: data['businessId'] as String?,
    data: <String, String>{
      for (final MapEntry<String, Object?> entry in data.entries)
        if (entry.value != null) entry.key: '${entry.value}',
    },
  );

  /// `order.created`, `cash_session.difference`, `transfer.sent`.
  final String type;
  final String? businessId;
  final Map<String, String> data;

  @override
  List<Object?> get props => <Object?>[type, businessId, data];
}

/// The device's push notifications (FCM). The backend sends them; the app
/// registers its token and opens what a tapped one is about.
abstract interface class PushService {
  /// Configured and allowed on this device.
  bool get isEnabled;

  /// Starts the service and asks for the permission once.
  Future<void> start();

  /// This device's token, or `null` without push.
  Future<String?> token();

  Stream<String> get tokenRefresh;

  /// Tapped while the app was in the background.
  Stream<PushTap> get taps;

  /// The one that opened the app, if any.
  Future<PushTap?> initialTap();

  /// One arrived with the app open (the system shows nothing then).
  Stream<void> get received;
}

/// No push: not configured, or the demo.
final class DisabledPushService implements PushService {
  const DisabledPushService();

  @override
  bool get isEnabled => false;

  @override
  Future<void> start() async {}

  @override
  Future<String?> token() async => null;

  @override
  Stream<String> get tokenRefresh => const Stream<String>.empty();

  @override
  Stream<PushTap> get taps => const Stream<PushTap>.empty();

  @override
  Future<PushTap?> initialTap() async => null;

  @override
  Stream<void> get received => const Stream<void>.empty();
}

/// [PushService] over `firebase_messaging`, with the project of
/// [FirebaseConfig]. Messages carry a `notification`, so the system shows
/// them in the background without a handler of ours.
final class FirebasePushService implements PushService {
  bool _started = false;
  bool _allowed = false;

  FirebaseMessaging get _messaging => FirebaseMessaging.instance;

  @override
  bool get isEnabled => _started && _allowed;

  @override
  Future<void> start() async {
    if (_started) return;
    try {
      await Firebase.initializeApp(options: FirebaseConfig.options);
      final NotificationSettings settings = await _messaging
          .requestPermission();
      _allowed =
          settings.authorizationStatus == AuthorizationStatus.authorized ||
          settings.authorizationStatus == AuthorizationStatus.provisional;
      _started = true;
    } on Object {
      // A bad project or no Play services: the app works without push.
      _started = false;
    }
  }

  @override
  Future<String?> token() async {
    if (!isEnabled) return null;
    try {
      // The backend sends with registration tokens (`sendEachForMulticast`),
      // not with the installation ids of `register()`/`onRegistered`.
      // ignore: deprecated_member_use
      return await _messaging.getToken();
    } on Object {
      return null;
    }
  }

  @override
  Stream<String> get tokenRefresh =>
      // ignore: deprecated_member_use, see [token].
      _started ? _messaging.onTokenRefresh : const Stream<String>.empty();

  @override
  Stream<PushTap> get taps => _started
      ? FirebaseMessaging.onMessageOpenedApp.map(
          (RemoteMessage message) => PushTap.fromData(message.data),
        )
      : const Stream<PushTap>.empty();

  @override
  Future<PushTap?> initialTap() async {
    if (!_started) return null;
    final RemoteMessage? message = await _messaging.getInitialMessage();
    return message == null ? null : PushTap.fromData(message.data);
  }

  @override
  Stream<void> get received => _started
      ? FirebaseMessaging.onMessage.map((_) {})
      : const Stream<void>.empty();
}
