import 'dart:convert';

import 'package:flutter_secure_storage/flutter_secure_storage.dart';

/// What survives an app restart: the tokens, the session payload (user and
/// memberships) and the business, branch and register the POS works with.
final class StoredSession {
  const StoredSession({
    required this.accessToken,
    required this.refreshToken,
    required this.accessTokenExpiresAt,
    this.payload = const <String, Object?>{},
    this.businessId,
    this.branchId,
    this.cashRegisterId,
  });

  factory StoredSession.fromJson(Map<String, Object?> json) => StoredSession(
    accessToken: json['accessToken']! as String,
    refreshToken: json['refreshToken']! as String,
    accessTokenExpiresAt: DateTime.parse(
      json['accessTokenExpiresAt']! as String,
    ),
    payload: (json['payload'] as Map<String, Object?>?) ?? <String, Object?>{},
    businessId: json['businessId'] as String?,
    branchId: json['branchId'] as String?,
    cashRegisterId: json['cashRegisterId'] as String?,
  );

  final String accessToken;
  final String refreshToken;
  final DateTime accessTokenExpiresAt;

  /// Last `SessionDto` of the API (`user`, `memberships`).
  final Map<String, Object?> payload;
  final String? businessId;
  final String? branchId;
  final String? cashRegisterId;

  StoredSession copyWith({
    String? accessToken,
    String? refreshToken,
    DateTime? accessTokenExpiresAt,
    Map<String, Object?>? payload,
    String? businessId,
    String? branchId,
    String? cashRegisterId,
    bool clearBranch = false,
    bool clearCashRegister = false,
  }) => StoredSession(
    accessToken: accessToken ?? this.accessToken,
    refreshToken: refreshToken ?? this.refreshToken,
    accessTokenExpiresAt: accessTokenExpiresAt ?? this.accessTokenExpiresAt,
    payload: payload ?? this.payload,
    businessId: businessId ?? this.businessId,
    branchId: clearBranch ? null : (branchId ?? this.branchId),
    cashRegisterId: clearCashRegister || clearBranch
        ? null
        : (cashRegisterId ?? this.cashRegisterId),
  );

  Map<String, Object?> toJson() => <String, Object?>{
    'accessToken': accessToken,
    'refreshToken': refreshToken,
    'accessTokenExpiresAt': accessTokenExpiresAt.toIso8601String(),
    'payload': payload,
    'businessId': businessId,
    'branchId': branchId,
    'cashRegisterId': cashRegisterId,
  };
}

/// Keeps the [StoredSession] between launches.
abstract interface class TokenStore {
  Future<StoredSession?> read();

  Future<void> write(StoredSession session);

  Future<void> clear();
}

/// Android Keystore / iOS Keychain.
final class SecureTokenStore implements TokenStore {
  SecureTokenStore([FlutterSecureStorage? storage])
    : _storage = storage ?? const FlutterSecureStorage();

  static const String _key = 'cumavi.session.v1';

  final FlutterSecureStorage _storage;

  @override
  Future<StoredSession?> read() async {
    try {
      final String? raw = await _storage.read(key: _key);
      if (raw == null) return null;
      return StoredSession.fromJson(jsonDecode(raw) as Map<String, Object?>);
    } on Object {
      // Corrupt or unreadable (e.g. restored backup): start signed out.
      await clear();
      return null;
    }
  }

  @override
  Future<void> write(StoredSession session) =>
      _storage.write(key: _key, value: jsonEncode(session.toJson()));

  @override
  Future<void> clear() => _storage.delete(key: _key);
}

/// For tests and platforms without secure storage.
final class InMemoryTokenStore implements TokenStore {
  InMemoryTokenStore([this._session]);

  StoredSession? _session;

  @override
  Future<StoredSession?> read() async => _session;

  @override
  Future<void> write(StoredSession session) async => _session = session;

  @override
  Future<void> clear() async => _session = null;
}
