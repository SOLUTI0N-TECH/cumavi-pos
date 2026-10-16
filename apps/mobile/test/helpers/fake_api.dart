import 'dart:convert';
import 'dart:typed_data';

import 'package:cumavi_pos_mobile/core/network/api_client.dart';
import 'package:cumavi_pos_mobile/core/network/api_config.dart';
import 'package:cumavi_pos_mobile/core/network/api_session.dart';
import 'package:cumavi_pos_mobile/core/network/token_store.dart';
import 'package:dio/dio.dart';

typedef Handler = ResponseBody Function(RequestOptions options);

/// Answers requests with canned responses (recorded API envelopes).
final class FakeAdapter implements HttpClientAdapter {
  FakeAdapter(this.handler);

  final Handler handler;
  final List<RequestOptions> requests = <RequestOptions>[];

  @override
  Future<ResponseBody> fetch(
    RequestOptions options,
    Stream<Uint8List>? requestStream,
    Future<void>? cancelFuture,
  ) async {
    requests.add(options);
    return handler(options);
  }

  @override
  void close({bool force = false}) {}
}

ResponseBody json(int status, Object body) => ResponseBody.fromString(
  jsonEncode(body),
  status,
  headers: <String, List<String>>{
    Headers.contentTypeHeader: <String>[Headers.jsonContentType],
  },
);

Map<String, Object?> sessionDto(String access) => <String, Object?>{
  'accessToken': access,
  'accessTokenExpiresIn': 900,
  'refreshToken': 'refresh-$access',
  'user': <String, Object?>{'id': 'u1', 'displayName': 'Ana Choque'},
  'memberships': <Object?>[],
};

Dio dioWith(FakeAdapter adapter, {bool validateAll = true}) => Dio(
  BaseOptions(
    baseUrl: ApiConfig.apiUrl('http://api.test'),
    validateStatus: validateAll ? (_) => true : null,
  ),
)..httpClientAdapter = adapter;

/// `{ok: true, data}`, the API envelope of a success.
ResponseBody ok(Object? data, {int status = 200}) =>
    json(status, <String, Object?>{'ok': true, 'data': data});

/// An [ApiClient] signed in to business `b1`, branch `c1`, whose requests
/// [adapter] answers.
Future<ApiClient> fakeClient(FakeAdapter adapter) async {
  final ApiSession session = ApiSession(
    baseUrl: 'http://api.test',
    store: InMemoryTokenStore(),
  );
  await session.start(sessionDto('a1'));
  await session.setContext(businessId: 'b1', branchId: 'c1');
  return ApiClient(
    baseUrl: 'http://api.test',
    session: session,
    dio: dioWith(adapter),
  );
}
