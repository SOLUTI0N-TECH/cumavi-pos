import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// What the lock of this phone remembers across restarts: whether it is
/// locked (closing the app does not skip the PIN) and after how many idle
/// minutes it locks by itself (0 = never).
typedef DeviceLockSettings = ({bool locked, int autoLockMinutes});

abstract interface class DeviceLockStore {
  Future<DeviceLockSettings> read();

  Future<void> write(DeviceLockSettings settings);
}

/// Android Keystore / iOS Keychain, next to the session.
final class SecureDeviceLockStore implements DeviceLockStore {
  SecureDeviceLockStore([FlutterSecureStorage? storage])
    : _storage = storage ?? const FlutterSecureStorage();

  static const String _key = 'cumavi.lock.v1';

  final FlutterSecureStorage _storage;

  @override
  Future<DeviceLockSettings> read() async {
    try {
      final String? raw = await _storage.read(key: _key);
      if (raw == null) return (locked: false, autoLockMinutes: 0);
      final Map<String, Object?> json = jsonDecode(raw) as Map<String, Object?>;
      return (
        locked: json['locked'] == true,
        autoLockMinutes: (json['autoLockMinutes'] as num?)?.toInt() ?? 0,
      );
    } on Object {
      return (locked: false, autoLockMinutes: 0);
    }
  }

  @override
  Future<void> write(DeviceLockSettings settings) => _storage.write(
    key: _key,
    value: jsonEncode(<String, Object?>{
      'locked': settings.locked,
      'autoLockMinutes': settings.autoLockMinutes,
    }),
  );
}

/// For the demo on desktop and the tests.
final class InMemoryDeviceLockStore implements DeviceLockStore {
  DeviceLockSettings _settings = (locked: false, autoLockMinutes: 0);

  @override
  Future<DeviceLockSettings> read() async => _settings;

  @override
  Future<void> write(DeviceLockSettings settings) async => _settings = settings;
}
