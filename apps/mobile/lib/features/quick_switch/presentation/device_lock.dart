import 'package:flutter/foundation.dart';

import '../data/device_lock_store.dart';

/// Whether this shared phone is locked until someone types their PIN, and
/// when it locks by itself. The router listens to it (`/lock`).
class DeviceLock extends ChangeNotifier {
  DeviceLock(this._store);

  final DeviceLockStore _store;
  bool _locked = false;
  int _autoLockMinutes = 0;

  bool get isLocked => _locked;

  /// 0 = never.
  int get autoLockMinutes => _autoLockMinutes;

  /// Reads what was saved, before the first screen.
  Future<void> restore() async {
    final DeviceLockSettings settings = await _store.read();
    _locked = settings.locked;
    _autoLockMinutes = settings.autoLockMinutes;
    notifyListeners();
  }

  Future<void> lock() => _set(locked: true);

  Future<void> unlock() => _set(locked: false);

  Future<void> setAutoLock(int minutes) => _set(autoLockMinutes: minutes);

  Future<void> _set({bool? locked, int? autoLockMinutes}) async {
    final bool changed =
        (locked != null && locked != _locked) ||
        (autoLockMinutes != null && autoLockMinutes != _autoLockMinutes);
    if (!changed) return;
    _locked = locked ?? _locked;
    _autoLockMinutes = autoLockMinutes ?? _autoLockMinutes;
    notifyListeners();
    await _store.write((locked: _locked, autoLockMinutes: _autoLockMinutes));
  }
}
