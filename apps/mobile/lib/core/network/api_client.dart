import 'package:dio/dio.dart';
import 'package:uuid/uuid.dart';

import '../error/exceptions.dart';
import 'api_config.dart';
import 'api_session.dart';

/// HTTP client of the Cumavi API.
///
/// - Unwraps the envelope `{ok, data}` and returns `data`.
/// - Sends `Authorization`, `x-business-id` and `x-branch-id` from the
///   [ApiSession]; a 401 refreshes the token once and retries.
/// - Turns every error into a [DataSourceException] whose code is the API's
///   `code` (same names as [FailureCode]), or `networkUnavailable` when the
///   server can't be reached, so repositories keep catching one type.
final class ApiClient {
  ApiClient({required String baseUrl, required ApiSession session, Dio? dio})
    : _session = session,
      _dio =
          dio ??
          Dio(
            BaseOptions(
              baseUrl: ApiConfig.apiUrl(baseUrl),
              connectTimeout: const Duration(seconds: 15),
              receiveTimeout: const Duration(seconds: 30),
              // Errors are read from the body, not thrown by status.
              validateStatus: (_) => true,
            ),
          );

  final ApiSession _session;
  final Dio _dio;

  static const Uuid _uuid = Uuid();

  /// Ids generated on the device for writes the server deduplicates.
  static String newId() => _uuid.v7();

  Future<Object?> get(String path, {Map<String, Object?>? query}) =>
      _send('GET', path, query: query);

  /// [idempotencyKey]: same key on retries of the same write (the body's
  /// `id` when it has one).
  Future<Object?> post(String path, {Object? body, String? idempotencyKey}) =>
      _send('POST', path, body: body, idempotencyKey: idempotencyKey);

  Future<Object?> put(String path, {Object? body}) =>
      _send('PUT', path, body: body);

  Future<Object?> patch(String path, {Object? body}) =>
      _send('PATCH', path, body: body);

  Future<Object?> delete(String path) => _send('DELETE', path);

  /// Multipart upload of one image (`file` field).
  Future<Object?> upload(String path, {required String filePath}) async {
    final FormData form = FormData.fromMap(<String, Object?>{
      'file': await MultipartFile.fromFile(filePath),
    });
    return _send('POST', path, body: form);
  }

  Future<Object?> _send(
    String method,
    String path, {
    Object? body,
    Map<String, Object?>? query,
    String? idempotencyKey,
    bool retried = false,
  }) async {
    final Response<Object?> response;
    try {
      response = await _dio.request<Object?>(
        path,
        data: body,
        queryParameters: query == null
            ? null
            : <String, Object?>{
                for (final MapEntry<String, Object?> entry in query.entries)
                  if (entry.value != null) entry.key: entry.value,
              },
        options: Options(method: method, headers: _headers(idempotencyKey)),
      );
    } on DioException {
      throw const DataSourceException(FailureCode.networkUnavailable);
    }

    final int status = response.statusCode ?? 0;
    final Map<String, Object?> envelope = response.data is Map<String, Object?>
        ? response.data! as Map<String, Object?>
        : <String, Object?>{};
    if (status == 204) return null;
    if (status >= 200 && status < 300 && envelope['ok'] == true) {
      return envelope['data'];
    }

    final String? code = envelope['code'] as String?;
    if (status == 401 && !retried && _session.isSignedIn) {
      if (await _session.refresh()) {
        return _send(
          method,
          path,
          body: body,
          query: query,
          idempotencyKey: idempotencyKey,
          retried: true,
        );
      }
      throw const DataSourceException(FailureCode.sessionExpired);
    }
    // The server's `message` is English and for developers: the app words
    // the code itself. Repositories read `details` when they need values.
    throw DataSourceException(
      FailureCode.values.asNameMap()[code] ?? FailureCode.unexpected,
      details: envelope['details'] as Map<String, Object?>?,
    );
  }

  Map<String, Object?> _headers(String? idempotencyKey) => <String, Object?>{
    if (_session.accessToken != null)
      'Authorization': 'Bearer ${_session.accessToken}',
    if (_session.businessId != null) 'x-business-id': _session.businessId,
    if (_session.branchId != null) 'x-branch-id': _session.branchId,
    'Idempotency-Key': ?idempotencyKey,
  };
}
