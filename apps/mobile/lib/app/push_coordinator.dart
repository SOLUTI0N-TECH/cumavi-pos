import 'dart:async';

import '../core/services/push_service.dart';
import '../core/usecases/use_case.dart';
import '../features/notifications/domain/notifications.dart';

/// The push notifications in the app: starts them, keeps this
/// installation's token in the backend while signed in, and hands over the
/// ones the user taps.
final class PushCoordinator {
  PushCoordinator({
    required PushService push,
    required SyncDevice syncDevice,
    required bool Function() isSignedIn,
    required Future<void> Function(PushTap tap) onTap,
    Stream<void>? signIns,
  }) : _push = push,
       _syncDevice = syncDevice,
       _isSignedIn = isSignedIn,
       _onTap = onTap,
       _signIns = signIns ?? const Stream<void>.empty();

  final PushService _push;
  final SyncDevice _syncDevice;
  final bool Function() _isSignedIn;
  final Future<void> Function(PushTap tap) _onTap;
  final Stream<void> _signIns;
  final List<StreamSubscription<Object?>> _subscriptions =
      <StreamSubscription<Object?>>[];

  Future<void> start() async {
    await _push.start();
    if (!_push.isEnabled) return;
    _subscriptions.addAll(<StreamSubscription<Object?>>[
      _push.tokenRefresh.listen((_) => _sync()),
      _signIns.listen((_) => _sync()),
      _push.taps.listen(_onTap),
    ]);
    // The one that opened the app.
    if (await _push.initialTap() case final PushTap tap) await _onTap(tap);
    await _sync();
  }

  Future<void> _sync() async {
    if (_isSignedIn()) await _syncDevice(const NoParams());
  }

  Future<void> dispose() async {
    for (final StreamSubscription<Object?> subscription in _subscriptions) {
      await subscription.cancel();
    }
  }
}
