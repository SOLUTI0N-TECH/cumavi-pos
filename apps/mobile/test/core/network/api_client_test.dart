import 'dart:convert';
import 'dart:typed_data';

import 'package:cumavi_pos_mobile/core/error/exceptions.dart';
import 'package:cumavi_pos_mobile/core/network/api_client.dart';
import 'package:cumavi_pos_mobile/core/network/api_config.dart';
import 'package:cumavi_pos_mobile/core/network/api_session.dart';
import 'package:cumavi_pos_mobile/core/network/token_store.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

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

void main() {
  late InMemoryTokenStore store;

  setUp(() => store = InMemoryTokenStore());

  test('unwraps the envelope and sends the context headers', () async {
    final FakeAdapter adapter = FakeAdapter(
      (_) => json(200, <String, Object?>{
        'ok': true,
        'data': <String, Object?>{'id': 'p1'},
      }),
    );
    final ApiSession session = ApiSession(
      baseUrl: 'http://api.test',
      store: store,
    );
    await session.start(sessionDto('a1'));
    await session.setContext(businessId: 'b1', branchId: 'c1');
    final ApiClient client = ApiClient(
      baseUrl: 'http://api.test',
      session: session,
      dio: dioWith(adapter),
    );

    final Object? data = await client.post(
      '/sales',
      body: <String, Object?>{'id': 's1'},
      idempotencyKey: 's1',
    );

    expect(data, <String, Object?>{'id': 'p1'});
    final RequestOptions request = adapter.requests.single;
    expect(request.uri.toString(), 'http://api.test/v1/sales');
    expect(request.headers['Authorization'], 'Bearer a1');
    expect(request.headers['x-business-id'], 'b1');
    expect(request.headers['x-branch-id'], 'c1');
    expect(request.headers['Idempotency-Key'], 's1');
  });

  test('maps the API code to the failure code with its details', () async {
    final FakeAdapter adapter = FakeAdapter(
      (_) => json(409, <String, Object?>{
        'ok': false,
        'code': 'priceChanged',
        'message': 'Some prices changed',
        'details': <String, Object?>{
          'lines': <Object?>[
            <String, Object?>{'current': 120},
          ],
        },
      }),
    );
    final ApiClient client = ApiClient(
      baseUrl: 'http://api.test',
      session: ApiSession(baseUrl: 'http://api.test', store: store),
      dio: dioWith(adapter),
    );

    await expectLater(
      client.post('/sales'),
      throwsA(
        isA<DataSourceException>()
            .having((e) => e.code, 'code', FailureCode.priceChanged)
            .having((e) => e.details?['lines'], 'details', isNotEmpty),
      ),
    );
  });

  test(
    'an unknown code is unexpected; no connection is networkUnavailable',
    () async {
      final ApiClient unknown = ApiClient(
        baseUrl: 'http://api.test',
        session: ApiSession(baseUrl: 'http://api.test', store: store),
        dio: dioWith(
          FakeAdapter(
            (_) => json(500, <String, Object?>{'ok': false, 'code': 'boom'}),
          ),
        ),
      );
      await expectLater(
        unknown.get('/x'),
        throwsA(
          isA<DataSourceException>().having(
            (e) => e.code,
            'code',
            FailureCode.unexpected,
          ),
        ),
      );

      final ApiClient offline = ApiClient(
        baseUrl: 'http://api.test',
        session: ApiSession(baseUrl: 'http://api.test', store: store),
        dio: dioWith(
          FakeAdapter(
            (RequestOptions options) => throw DioException.connectionError(
              requestOptions: options,
              reason: 'offline',
            ),
          ),
        ),
      );
      await expectLater(
        offline.get('/x'),
        throwsA(
          isA<DataSourceException>().having(
            (e) => e.code,
            'code',
            FailureCode.networkUnavailable,
          ),
        ),
      );
    },
  );

  test('refreshes once on 401 and retries with the new token', () async {
    final FakeAdapter refreshAdapter = FakeAdapter(
      (_) => json(200, <String, Object?>{'ok': true, 'data': sessionDto('a2')}),
    );
    final ApiSession session = ApiSession(
      baseUrl: 'http://api.test',
      store: store,
      dio: dioWith(refreshAdapter, validateAll: false),
    );
    await session.start(sessionDto('a1'));
    final FakeAdapter adapter = FakeAdapter(
      (RequestOptions options) =>
          options.headers['Authorization'] == 'Bearer a1'
          ? json(401, <String, Object?>{'ok': false, 'code': 'unauthenticated'})
          : json(200, <String, Object?>{'ok': true, 'data': 'fresh'}),
    );
    final ApiClient client = ApiClient(
      baseUrl: 'http://api.test',
      session: session,
      dio: dioWith(adapter),
    );

    // Two calls at once share one refresh.
    final List<Object?> results = await Future.wait(<Future<Object?>>[
      client.get('/a'),
      client.get('/b'),
    ]);

    expect(results, <Object?>['fresh', 'fresh']);
    expect(refreshAdapter.requests, hasLength(1));
    expect(session.accessToken, 'a2');
    expect((await store.read())!.refreshToken, 'refresh-a2');
  });

  test('a rejected refresh ends the session', () async {
    final ApiSession session = ApiSession(
      baseUrl: 'http://api.test',
      store: store,
      dio: dioWith(
        FakeAdapter(
          (_) => json(401, <String, Object?>{
            'ok': false,
            'code': 'refreshTokenInvalid',
          }),
        ),
        validateAll: false,
      ),
    );
    await session.start(sessionDto('a1'));
    final List<void> expired = <void>[];
    session.expired.listen(expired.add);
    final ApiClient client = ApiClient(
      baseUrl: 'http://api.test',
      session: session,
      dio: dioWith(
        FakeAdapter(
          (_) => json(401, <String, Object?>{
            'ok': false,
            'code': 'unauthenticated',
          }),
        ),
      ),
    );

    await expectLater(
      client.get('/a'),
      throwsA(
        isA<DataSourceException>().having(
          (e) => e.code,
          'code',
          FailureCode.sessionExpired,
        ),
      ),
    );
    await pumpEventQueue();
    expect(session.isSignedIn, isFalse);
    expect(await store.read(), isNull);
    expect(expired, hasLength(1));
  });
}
