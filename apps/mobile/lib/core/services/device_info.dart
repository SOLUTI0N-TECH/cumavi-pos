import 'package:equatable/equatable.dart';
import 'package:flutter/foundation.dart';
import 'package:flutter_secure_storage/flutter_secure_storage.dart';
import 'package:package_info_plus/package_info_plus.dart';

import '../network/api_client.dart';
import '../network/json.dart';

/// This installation of the app, as the backend's `user_devices` knows it:
/// the push notifications go to it while it is signed in.
final class DeviceInfo extends Equatable {
  const DeviceInfo({
    required this.installationId,
    required this.platform,
    this.appVersion,
  });

  /// Created once per installation.
  final String installationId;

  /// `android`, `ios` or `web`.
  final String platform;
  final String? appVersion;

  /// The `device` of the login and register bodies.
  Json toJson({String? fcmToken}) => <String, Object?>{
    'installationId': installationId,
    'platform': platform,
    'appVersion': ?appVersion,
    'fcmToken': ?fcmToken,
  };

  @override
  List<Object?> get props => <Object?>[installationId, platform, appVersion];
}

abstract interface class DeviceInfoProvider {
  Future<DeviceInfo> current();
}

/// The installation id kept in the secure storage, the platform and the
/// app's version.
final class StoredDeviceInfoProvider implements DeviceInfoProvider {
  StoredDeviceInfoProvider([FlutterSecureStorage? storage])
    : _storage = storage ?? const FlutterSecureStorage();

  static const String _key = 'cumavi.installation.v1';

  final FlutterSecureStorage _storage;
  DeviceInfo? _info;

  @override
  Future<DeviceInfo> current() async {
    if (_info case final DeviceInfo info) return info;
    String? id;
    try {
      id = await _storage.read(key: _key);
      if (id == null) {
        id = ApiClient.newId();
        await _storage.write(key: _key, value: id);
      }
    } on Object {
      // Unreadable storage: an id for this run only.
      id ??= ApiClient.newId();
    }
    String? version;
    try {
      version = (await PackageInfo.fromPlatform()).version;
    } on Object {
      version = null;
    }
    return _info = DeviceInfo(
      installationId: id,
      platform: defaultTargetPlatform == TargetPlatform.iOS ? 'ios' : 'android',
      appVersion: version,
    );
  }
}

/// A fixed installation, for tests.
final class FixedDeviceInfoProvider implements DeviceInfoProvider {
  const FixedDeviceInfoProvider(this.info);

  final DeviceInfo info;

  @override
  Future<DeviceInfo> current() async => info;
}
