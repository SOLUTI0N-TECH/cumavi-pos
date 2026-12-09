import 'dart:async';

import 'package:dio/dio.dart';

import 'api_config.dart';
import 'token_store.dart';

/// Tokens and context of the signed-in user against the API.
///
/// Access tokens last 15 minutes; [refresh] rotates the refresh token
/// (single flight: concurrent 401s share one refresh). When the refresh is
/// rejected the session ends and [expired] fires so the app returns to the
/// sign-in screen.
final class ApiSession {
  ApiSession({required String baseUrl, required TokenStore store, Dio? dio})
    : _store = store,
      _dio =
          dio ??
          Dio(
            BaseOptions(
              baseUrl: ApiConfig.apiUrl(baseUrl),
              connectTimeout: const Duration(seconds: 15),
              receiveTimeout: const Duration(seconds: 30),
            ),
          );

  final TokenStore _store;

  /// Without interceptors: the refresh call must never refresh itself.
  final Dio _dio;

  final StreamController<void> _expired = StreamController<void>.broadcast();
  final StreamController<Map<String, Object?>> _payloads =
      StreamController<Map<String, Object?>>.broadcast();
  final StreamController<void> _changes = StreamController<void>.broadcast();

  StoredSession? _session;
  Completer<bool>? _refreshing;

  StoredSession? get current => _session;

  bool get isSignedIn => _session != null;

  String? get accessToken => _session?.accessToken;

  /// The signed-in user (changes with a PIN switch).
  String? get userId => switch (_session?.payload['user']) {
    {'id': final String id} => id,
    _ => null,
  };

  String? get businessId => _session?.businessId;

  String? get branchId => _session?.branchId;

  String? get cashRegisterId => _session?.cashRegisterId;

  /// Fires when the session can't be renewed (signed out elsewhere, revoked).
  Stream<void> get expired => _expired.stream;

  /// Every new `SessionDto` (login, refresh, password change).
  Stream<Map<String, Object?>> get payloads => _payloads.stream;

  /// Signed in or out, new tokens, or another business or branch: what the
  /// realtime socket follows.
  Stream<void> get changes => _changes.stream;

  Future<StoredSession?> restore() async {
    _session = await _store.read();
    _changes.add(null);
    return _session;
  }

  /// Starts or replaces the session with a `SessionDto` of the API.
  Future<void> start(Map<String, Object?> dto) async {
    final StoredSession? previous = _session;
    _session = StoredSession(
      accessToken: dto['accessToken']! as String,
      refreshToken: dto['refreshToken']! as String,
      accessTokenExpiresAt: DateTime.now().add(
        Duration(
          seconds: (dto['accessTokenExpiresIn'] as num?)?.toInt() ?? 900,
        ),
      ),
      payload: <String, Object?>{
        'user': dto['user'],
        'memberships': dto['memberships'],
      },
      businessId: previous?.businessId,
      branchId: previous?.branchId,
      cashRegisterId: previous?.cashRegisterId,
    );
    await _store.write(_session!);
    _payloads.add(_session!.payload);
    _changes.add(null);
  }

  /// Updates the cached payload (e.g. after `GET /me/memberships`).
  Future<void> updatePayload(Map<String, Object?> changes) async {
    final StoredSession? session = _session;
    if (session == null) return;
    _session = session.copyWith(
      payload: <String, Object?>{...session.payload, ...changes},
    );
    await _store.write(_session!);
  }

  Future<void> setContext({
    String? businessId,
    String? branchId,
    String? cashRegisterId,
    bool clearBranch = false,
    bool clearCashRegister = false,
  }) async {
    final StoredSession? session = _session;
    if (session == null) return;
    _session = session.copyWith(
      businessId: businessId,
      branchId: branchId,
      cashRegisterId: cashRegisterId,
      clearBranch: clearBranch,
      clearCashRegister: clearCashRegister,
    );
    await _store.write(_session!);
    _changes.add(null);
  }

  /// New access token with the refresh token. `false` ends the session.
  Future<bool> refresh() {
    final Completer<bool>? inFlight = _refreshing;
    if (inFlight != null) return inFlight.future;
    final Completer<bool> completer = Completer<bool>();
    _refreshing = completer;
    _doRefresh().then(completer.complete).whenComplete(() {
      _refreshing = null;
    });
    return completer.future;
  }

  Future<bool> _doRefresh() async {
    final String? refreshToken = _session?.refreshToken;
    if (refreshToken == null) return false;
    try {
      final Response<Map<String, Object?>> response = await _dio
          .post<Map<String, Object?>>(
            '/auth/refresh',
            data: <String, Object?>{'refreshToken': refreshToken},
          );
      await start(response.data!['data']! as Map<String, Object?>);
      return true;
    } on DioException catch (error) {
      // No connection: keep the session and let the caller retry later.
      if (error.response == null) return false;
      await end();
      return false;
    }
  }

  /// Forgets everything (sign-out or revoked session).
  Future<void> end({bool notify = true}) async {
    final bool wasSignedIn = _session != null;
    _session = null;
    await _store.clear();
    _changes.add(null);
    if (notify && wasSignedIn) _expired.add(null);
  }
}
