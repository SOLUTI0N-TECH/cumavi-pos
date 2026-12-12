import 'dart:async';

import 'package:flutter/widgets.dart';

import 'device_lock.dart';

/// Locks the phone after [DeviceLock.autoLockMinutes] without a touch, or
/// when it comes back from the background after that long. Only when
/// [canLock] (someone signed in who has a PIN to come back with).
class InactivityLock extends StatefulWidget {
  const InactivityLock({
    required this.lock,
    required this.canLock,
    required this.child,
    super.key,
  });

  final DeviceLock lock;
  final bool Function() canLock;
  final Widget child;

  @override
  State<InactivityLock> createState() => _InactivityLockState();
}

class _InactivityLockState extends State<InactivityLock> {
  Timer? _timer;
  DateTime? _pausedAt;
  late final AppLifecycleListener _lifecycle;

  Duration? get _limit {
    final int minutes = widget.lock.autoLockMinutes;
    return minutes <= 0 ? null : Duration(minutes: minutes);
  }

  @override
  void initState() {
    super.initState();
    _lifecycle = AppLifecycleListener(
      onPause: () {
        _pausedAt = DateTime.now();
        _timer?.cancel();
      },
      onResume: _onResume,
    );
    widget.lock.addListener(_restart);
    _restart();
  }

  @override
  void didUpdateWidget(InactivityLock oldWidget) {
    super.didUpdateWidget(oldWidget);
    if (oldWidget.lock != widget.lock) {
      oldWidget.lock.removeListener(_restart);
      widget.lock.addListener(_restart);
      _restart();
    }
  }

  @override
  void dispose() {
    widget.lock.removeListener(_restart);
    _timer?.cancel();
    _lifecycle.dispose();
    super.dispose();
  }

  void _restart() {
    _timer?.cancel();
    final Duration? limit = _limit;
    if (limit == null || widget.lock.isLocked) return;
    _timer = Timer(limit, _lockNow);
  }

  void _onResume() {
    final DateTime? pausedAt = _pausedAt;
    _pausedAt = null;
    final Duration? limit = _limit;
    if (pausedAt != null &&
        limit != null &&
        DateTime.now().difference(pausedAt) >= limit) {
      _lockNow();
    } else {
      _restart();
    }
  }

  void _lockNow() {
    if (widget.lock.isLocked || !widget.canLock()) {
      _restart();
      return;
    }
    unawaited(widget.lock.lock());
  }

  @override
  Widget build(BuildContext context) => Listener(
    behavior: HitTestBehavior.translucent,
    onPointerDown: (_) => _restart(),
    child: widget.child,
  );
}
