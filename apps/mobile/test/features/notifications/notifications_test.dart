import 'dart:async';

import 'package:cumavi_pos_mobile/app/push_coordinator.dart';
import 'package:cumavi_pos_mobile/app/router/app_router.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/network/api_client.dart';
import 'package:cumavi_pos_mobile/core/network/api_session.dart';
import 'package:cumavi_pos_mobile/core/network/json.dart';
import 'package:cumavi_pos_mobile/core/network/token_store.dart';
import 'package:cumavi_pos_mobile/core/services/device_info.dart';
import 'package:cumavi_pos_mobile/core/services/push_service.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/api/api_auth_repository.dart';
import 'package:cumavi_pos_mobile/features/auth/data/api/api_session_store.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/auth_repository.dart';
import 'package:cumavi_pos_mobile/features/notifications/data/notification_repositories.dart';
import 'package:cumavi_pos_mobile/features/notifications/domain/notifications.dart';
import 'package:cumavi_pos_mobile/features/notifications/presentation/notifications_cubit.dart';
import 'package:cumavi_pos_mobile/features/notifications/presentation/notifications_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:intl/date_symbol_data_local.dart';

import '../../helpers/fake_api.dart';
import '../../helpers/load_app_fonts.dart';

const DeviceInfo phone = DeviceInfo(
  installationId: 'inst-1',
  platform: 'android',
  appVersion: '0.1.0',
);

/// Push with a token, taps and refreshes on demand.
final class FakePush implements PushService {
  FakePush({this.currentToken = 'fcm-1', this.enabled = true, this.opening});

  String? currentToken;
  final bool enabled;
  final PushTap? opening;
  bool started = false;
  final StreamController<String> refreshes = StreamController<String>();
  final StreamController<PushTap> tapped = StreamController<PushTap>();

  @override
  bool get isEnabled => enabled && started;

  @override
  Future<void> start() async => started = true;

  @override
  Future<String?> token() async => enabled ? currentToken : null;

  @override
  Stream<String> get tokenRefresh => refreshes.stream;

  @override
  Stream<PushTap> get taps => tapped.stream;

  @override
  Future<PushTap?> initialTap() async => opening;

  @override
  Stream<void> get received => const Stream<void>.empty();
}

final class _Devices implements DeviceRepository {
  final List<String?> tokens = <String?>[];

  @override
  Future<Result<void>> register(DeviceInfo device, {String? fcmToken}) async {
    tokens.add(fcmToken);
    return const Success<void>(null);
  }
}

Map<String, Object?> notificationDto({String id = 'n1', String? readAt}) =>
    <String, Object?>{
      'id': id,
      'type': 'order.created',
      'title': 'Nuevo pedido #1001',
      'body': 'Ana Pérez · Bs 190',
      'data': <String, Object?>{'orderId': 'o1'},
      'branchId': 'c1',
      'readAt': readAt,
      'createdAt': '2026-10-15T14:00:00.000Z',
    };

void main() {
  group('against the API', () {
    test('reads the inbox with its unread count', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => request.method == 'GET'
            ? ok(<String, Object?>{
                'items': <Object?>[
                  notificationDto(),
                  notificationDto(id: 'n2', readAt: '2026-10-15T15:00:00Z'),
                ],
                'nextCursor': 'next',
                'unreadCount': 4,
              })
            : ResponseBody.fromString('', 204),
      );
      final RemoteNotificationRepository repository =
          RemoteNotificationRepository(client: await fakeClient(adapter));

      final NotificationPage page = (await repository.getPage()).valueOrNull!;
      await repository.markRead('n1');
      await repository.markAllRead();

      expect(page.unreadCount, 4);
      expect(page.hasMore, isTrue);
      expect(page.items.first.isUnread, isTrue);
      expect(page.items.first.target, const OrderTarget('o1'));
      expect(page.items.last.isUnread, isFalse);
      expect(
        adapter.requests.map((RequestOptions r) => '${r.method} ${r.uri.path}'),
        <String>[
          'GET /v1/notifications',
          'POST /v1/notifications/n1/read',
          'POST /v1/notifications/read-all',
        ],
      );
    });

    test('registers this installation with its push token', () async {
      final FakeAdapter adapter = FakeAdapter((_) => ok(<String, Object?>{}));
      final RemoteDeviceRepository repository = RemoteDeviceRepository(
        client: await fakeClient(adapter),
      );

      await SyncDevice(
        repository: repository,
        deviceInfo: const FixedDeviceInfoProvider(phone),
        push: FakePush(),
      )(const NoParams());
      await SyncDevice(
        repository: repository,
        deviceInfo: const FixedDeviceInfoProvider(phone),
        push: FakePush(enabled: false),
      )(const NoParams());

      // Without push there is nothing to tell.
      final RequestOptions sent = adapter.requests.single;
      expect('${sent.method} ${sent.uri.path}', 'PUT /v1/me/devices/inst-1');
      expect(sent.data, <String, Object?>{
        'platform': 'android',
        'appVersion': '0.1.0',
        'fcmToken': 'fcm-1',
      });
    });

    test('the login links this installation to the session', () async {
      final FakeAdapter adapter = FakeAdapter((_) => ok(sessionDto('a1')));
      final ApiSession session = ApiSession(
        baseUrl: 'http://api.test',
        store: InMemoryTokenStore(),
      );
      final ApiAuthRepository repository = ApiAuthRepository(
        client: ApiClient(
          baseUrl: 'http://api.test',
          session: session,
          dio: dioWith(adapter),
        ),
        session: session,
        store: ApiSessionStore(session),
        deviceInfo: const FixedDeviceInfoProvider(phone),
        push: FakePush(),
      );

      await repository.signInWithEmail(
        const EmailCredentials(email: 'ana@illimani.bo', password: 'caja2026x'),
      );

      expect(
        (adapter.requests.single.data as Json)['device'],
        <String, Object?>{
          'installationId': 'inst-1',
          'platform': 'android',
          'appVersion': '0.1.0',
          'fcmToken': 'fcm-1',
        },
      );
    });
  });

  test('a notification leads to its order, close, transfer or restock', () {
    expect(
      notificationPath(
        NotificationTarget.of('order.created', const <String, String>{
          'orderId': 'o1',
        })!,
      ),
      '/orders/o1',
    );
    expect(
      notificationPath(
        NotificationTarget.of('cash_session.difference', const <String, String>{
          'cashSessionId': 'cs1',
        })!,
      ),
      '/cash-register/sessions/cs1',
    );
    expect(
      notificationPath(
        NotificationTarget.of('transfer.sent', const <String, String>{
          'transferId': 't1',
        })!,
      ),
      '/transfers/t1',
    );
    expect(
      notificationPath(
        NotificationTarget.of('purchase.received', const <String, String>{
          'purchaseOrderId': 'po1',
        })!,
      ),
      '/more/purchases/orders/po1',
    );
    expect(
      notificationPath(
        NotificationTarget.of('stock.low', const <String, String>{
          'branchId': 'c1',
          'variantId': 'v1',
        })!,
      ),
      '/inventory/reorder',
    );
    expect(
      NotificationTarget.of('order.created', const <String, String>{}),
      isNull,
    );
    expect(
      PushTap.fromData(<String, Object?>{
        'type': 'order.created',
        'businessId': 'b1',
        'orderId': 'o1',
      }).data['orderId'],
      'o1',
    );
  });

  group('push in the app', () {
    test(
      'syncs the token, follows its refresh and opens the first tap',
      () async {
        final _Devices devices = _Devices();
        final FakePush push = FakePush(
          opening: const PushTap(
            type: 'order.created',
            data: <String, String>{'orderId': 'o1'},
          ),
        );
        final List<PushTap> opened = <PushTap>[];
        final PushCoordinator coordinator = PushCoordinator(
          push: push,
          syncDevice: SyncDevice(
            repository: devices,
            deviceInfo: const FixedDeviceInfoProvider(phone),
            push: push,
          ),
          isSignedIn: () => true,
          onTap: (PushTap tap) async => opened.add(tap),
        );

        await coordinator.start();
        push
          ..currentToken = 'fcm-2'
          ..refreshes.add('fcm-2')
          ..tapped.add(const PushTap(type: 'transfer.sent'));
        await pumpEventQueue();

        expect(devices.tokens, <String>['fcm-1', 'fcm-2']);
        expect(opened.map((PushTap t) => t.type), <String>[
          'order.created',
          'transfer.sent',
        ]);
        await coordinator.dispose();
      },
    );

    test('without push, or signed out, the backend is not told', () async {
      final _Devices devices = _Devices();
      final FakePush off = FakePush(enabled: false);
      await PushCoordinator(
        push: off,
        syncDevice: SyncDevice(
          repository: devices,
          deviceInfo: const FixedDeviceInfoProvider(phone),
          push: off,
        ),
        isSignedIn: () => true,
        onTap: (_) async {},
      ).start();
      final FakePush on = FakePush();
      await PushCoordinator(
        push: on,
        syncDevice: SyncDevice(
          repository: devices,
          deviceInfo: const FixedDeviceInfoProvider(phone),
          push: on,
        ),
        isSignedIn: () => false,
        onTap: (_) async {},
      ).start();

      expect(devices.tokens, isEmpty);
      expect(await const DisabledPushService().token(), isNull);
    });
  });

  group('the inbox', () {
    setUpAll(() async {
      await loadAppFonts();
      await initializeDateFormatting('es');
    });

    Future<NotificationsCubit> pump(
      WidgetTester tester, {
      List<NotificationTarget>? opened,
    }) async {
      tester.view
        ..physicalSize = const Size(1170, 2532)
        ..devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      final InMemoryNotificationRepository repository =
          InMemoryNotificationRepository();
      final NotificationsCubit cubit = NotificationsCubit(
        getNotifications: GetNotifications(repository),
        markRead: MarkNotificationRead(repository),
        markAllRead: MarkAllNotificationsRead(repository),
      );
      await tester.pumpWidget(
        BlocProvider<NotificationsCubit>.value(
          value: cubit,
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.bolivianSpanish,
            supportedLocales: AppLocalizations.supportedLocales,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            home: NotificationsScreen(
              onBack: () {},
              onOpen: (NotificationTarget target) => opened?.add(target),
            ),
          ),
        ),
      );
      await tester.pumpAndSettle();
      return cubit;
    }

    testWidgets('opening one marks it read and leads to it', (
      WidgetTester tester,
    ) async {
      final List<NotificationTarget> opened = <NotificationTarget>[];
      final NotificationsCubit cubit = await pump(tester, opened: opened);

      expect(find.text('Notificaciones'), findsOneWidget);
      expect(find.text('2 sin leer'), findsOneWidget);
      expect(
        find.byKey(const ValueKey<String>('unread-notification-1')),
        findsOneWidget,
      );

      await tester.tap(find.text('Nuevo pedido #1005'));
      await tester.pumpAndSettle();

      expect(opened.single, const OrderTarget('order-seed-1005'));
      expect(cubit.state.unreadCount, 1);
      expect(
        find.byKey(const ValueKey<String>('unread-notification-1')),
        findsNothing,
      );
    });

    testWidgets('"Marcar todo como leído" clears the badge', (
      WidgetTester tester,
    ) async {
      final NotificationsCubit cubit = await pump(tester);

      await tester.tap(find.byTooltip('Marcar todo como leído'));
      await tester.pumpAndSettle();

      expect(cubit.state.unreadCount, 0);
      expect(find.text('2 sin leer'), findsNothing);
      expect(find.byTooltip('Marcar todo como leído'), findsNothing);
      await cubit.load();
      expect(cubit.state.unreadCount, 0);
    });
  });
}
