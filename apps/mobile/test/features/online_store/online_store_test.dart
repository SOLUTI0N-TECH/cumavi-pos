import 'package:cumavi_pos_mobile/app/di/dependency_injection.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/theme/app_theme.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/auth/presentation/cubit/session_cubit.dart';
import 'package:cumavi_pos_mobile/features/online_store/data/remote_store_settings_repository.dart';
import 'package:cumavi_pos_mobile/features/online_store/domain/entities/store_settings.dart';
import 'package:cumavi_pos_mobile/features/online_store/domain/repositories/store_settings_repository.dart';
import 'package:cumavi_pos_mobile/features/online_store/domain/usecases/store_settings_usecases.dart';
import 'package:cumavi_pos_mobile/features/online_store/presentation/cubit/online_store_cubit.dart';
import 'package:cumavi_pos_mobile/features/online_store/presentation/screens/online_store_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter/material.dart';
import 'package:flutter_bloc/flutter_bloc.dart';
import 'package:flutter_test/flutter_test.dart';
import 'package:get_it/get_it.dart';
import 'package:intl/date_symbol_data_local.dart';

import '../../helpers/fake_api.dart';
import '../../helpers/load_app_fonts.dart';

Map<String, Object?> storeDto({
  bool isEnabled = true,
  bool miraDelivers = true,
}) => <String, Object?>{
  'isEnabled': isEnabled,
  'slug': 'illimani-store',
  'tagline': null,
  'bannerUrl': null,
  'whatsapp': '76543210',
  'deliveryBranchId': 'c2',
  'deliveryNote': null,
  'acceptOutsideHours': true,
  'showOutOfStock': false,
  'branches': <Object?>[
    <String, Object?>{
      'id': 'c1',
      'name': 'Sopocachi',
      'code': 'C1',
      'sellsOnline': true,
      'pickupEnabled': true,
      'deliveryEnabled': false,
      'openingHours': <Object?>[
        <String, Object?>{'weekday': 1, 'opens': '09:00', 'closes': '13:30'},
        <String, Object?>{'weekday': 1, 'opens': '15:00', 'closes': '20:00'},
      ],
    },
    <String, Object?>{
      'id': 'c2',
      'name': 'Miraflores',
      'code': 'C2',
      'sellsOnline': true,
      'pickupEnabled': false,
      'deliveryEnabled': miraDelivers,
      'openingHours': <Object?>[],
    },
  ],
};

void main() {
  group('against the API', () {
    test('reads the store with its branches and hours', () async {
      final FakeAdapter adapter = FakeAdapter((_) => ok(storeDto()));
      final RemoteStoreSettingsRepository repository =
          RemoteStoreSettingsRepository(client: await fakeClient(adapter));

      final StoreSettings settings =
          (await repository.getSettings()).valueOrNull!;

      expect(settings.slug, 'illimani-store');
      expect(settings.tagline, '');
      expect(settings.deliveryBranch?.name, 'Miraflores');
      expect(settings.branches.first.rangesFor(1), const <OpeningHoursRange>[
        OpeningHoursRange(weekday: 1, opensAt: 9 * 60, closesAt: 13 * 60 + 30),
        OpeningHoursRange(weekday: 1, opensAt: 15 * 60, closesAt: 20 * 60),
      ]);
      expect(adapter.requests.single.uri.path, '/v1/online-store');
    });

    test('saves only what changed, the branches before the store', () async {
      int reads = 0;
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(
          request.uri.path == '/v1/online-store'
              ? storeDto(miraDelivers: reads++ == 0)
              : <String, Object?>{},
        ),
      );
      final RemoteStoreSettingsRepository repository =
          RemoteStoreSettingsRepository(client: await fakeClient(adapter));
      final StoreSettings loaded =
          (await repository.getSettings()).valueOrNull!;

      final StoreBranch sopocachi = loaded.branches.first;
      final StoreBranch miraflores = loaded.branches.last;
      await repository.saveSettings(
        loaded
            .withBranch(
              sopocachi.copyWith(
                openingHours: const <OpeningHoursRange>[
                  OpeningHoursRange(weekday: 7, opensAt: 600, closesAt: 840),
                ],
              ),
            )
            .withBranch(miraflores.copyWith(deliveryEnabled: false))
            .copyWith(tagline: 'Ropa', clearDeliveryBranch: true),
      );

      final List<RequestOptions> sent = adapter.requests.skip(1).toList();
      expect(
        sent.map((RequestOptions r) => '${r.method} ${r.uri.path}'),
        <String>[
          'PUT /v1/branches/c1/opening-hours',
          'PATCH /v1/branches/c2',
          'PATCH /v1/online-store',
        ],
      );
      expect(sent[0].data, <String, Object?>{
        'hours': <Object?>[
          <String, Object?>{'weekday': 7, 'opens': '10:00', 'closes': '14:00'},
        ],
      });
      expect(sent[1].data, <String, Object?>{'deliveryEnabled': false});
      expect(sent[2].data, <String, Object?>{
        'tagline': 'Ropa',
        'deliveryBranchId': null,
      });
    });

    test('with nothing changed it only reads the store again', () async {
      final FakeAdapter adapter = FakeAdapter((_) => ok(storeDto()));
      final RemoteStoreSettingsRepository repository =
          RemoteStoreSettingsRepository(client: await fakeClient(adapter));
      final StoreSettings loaded =
          (await repository.getSettings()).valueOrNull!;

      await repository.saveSettings(loaded);

      expect(adapter.requests.map((RequestOptions r) => r.method), <String>[
        'GET',
        'GET',
      ]);
    });
  });

  group('rules', () {
    final StoreSettings store = RemoteStoreSettingsRepository.settingsFrom(
      storeDto(),
    );

    test('an enabled store needs pickup or a delivery branch', () {
      final StoreSettings noPickup = store.withBranch(
        store.branches.first.copyWith(pickupEnabled: false),
      );
      expect(StoreSettingsRules.validate(noPickup), isNull);

      final StoreSettings noWay = noPickup.withBranch(
        store.branches.last.copyWith(sellsOnline: false),
      );
      expect(
        StoreSettingsRules.validate(noWay)?.code,
        FailureCode.onlineFulfillmentRequired,
      );
      expect(
        StoreSettingsRules.validate(noWay.copyWith(isEnabled: false)),
        isNull,
      );
    });

    test('overlapping hours of a branch are rejected', () {
      final StoreSettings overlapping = store.withBranch(
        store.branches.last.copyWith(
          openingHours: const <OpeningHoursRange>[
            OpeningHoursRange(weekday: 2, opensAt: 540, closesAt: 780),
            OpeningHoursRange(weekday: 2, opensAt: 720, closesAt: 900),
          ],
        ),
      );
      expect(
        StoreSettingsRules.validate(overlapping)?.code,
        FailureCode.invalidOpeningHours,
      );
    });
  });

  group('the screen', () {
    setUpAll(loadAppFonts);

    Future<void> pump(
      WidgetTester tester, {
      List<Membership>? memberships,
    }) async {
      await GetIt.instance.reset();
      await initializeDateFormatting('es');
      configureDependencies(deviceServices: DeviceServices.demo);
      if (memberships != null) {
        injector
          ..unregister<SessionRepository>()
          ..registerSingleton<SessionRepository>(
            InMemorySessionStore(memberships: memberships),
          );
      }
      tester.view
        ..physicalSize = const Size(1170, 2532)
        ..devicePixelRatio = 3;
      addTearDown(tester.view.reset);
      await tester.pumpWidget(
        MultiBlocProvider(
          providers: <BlocProvider<dynamic>>[
            BlocProvider<SessionCubit>(
              create: (_) => injector<SessionCubit>()..refresh(),
            ),
            BlocProvider<OnlineStoreCubit>(
              create: (_) => injector<OnlineStoreCubit>(),
            ),
          ],
          child: MaterialApp(
            theme: AppTheme.light(),
            locale: AppLocale.bolivianSpanish,
            supportedLocales: AppLocalizations.supportedLocales,
            localizationsDelegates: AppLocalizations.localizationsDelegates,
            home: OnlineStoreScreen(onBack: () {}, onOpenPoster: () {}),
          ),
        ),
      );
      await tester.pump(const Duration(seconds: 1));
      await tester.pumpAndSettle();
    }

    Finder inBranch(String id, Finder finder) => find.descendant(
      of: find.byKey(ValueKey<String>('store-branch-$id')),
      matching: finder,
    );

    testWidgets('each branch has its switches; deliveries leave from one', (
      WidgetTester tester,
    ) async {
      await pump(tester);

      expect(find.text('Sopocachi · C1'), findsOneWidget);
      expect(find.text('Miraflores · C2'), findsOneWidget);
      final OnlineStoreCubit cubit = BlocProvider.of<OnlineStoreCubit>(
        tester.element(find.byType(OnlineStoreScreen)),
      );
      expect(cubit.state.draft!.deliveryBranch?.name, 'Miraflores');

      // Sopocachi starts delivering too, and is picked to send them.
      final Finder sopocachiDelivery = inBranch(
        'branch-1',
        find.byType(Switch),
      ).at(2);
      await tester.ensureVisible(sopocachiDelivery);
      await tester.pumpAndSettle();
      await tester.tap(sopocachiDelivery);
      await tester.pump();
      final Finder sopocachiChip = find.widgetWithText(ChoiceChip, 'Sopocachi');
      await tester.scrollUntilVisible(
        sopocachiChip,
        300,
        scrollable: find.byType(Scrollable).first,
      );
      expect(find.text('Los envíos salen de'), findsOneWidget);
      expect(
        tester
            .widget<ChoiceChip>(find.widgetWithText(ChoiceChip, 'Miraflores'))
            .selected,
        isTrue,
      );
      await tester.tap(sopocachiChip);
      await tester.pump();

      expect(cubit.state.draft!.deliveryBranch?.name, 'Sopocachi');
      expect(cubit.state.hasChanges, isTrue);
    });

    testWidgets('without branch.manage the branches are read-only', (
      WidgetTester tester,
    ) async {
      await pump(
        tester,
        memberships: const <Membership>[
          Membership(
            id: 'm-store',
            businessId: 'business-demo',
            businessName: 'Illimani Store',
            roleName: 'Encargado',
            permissions: <String>{'store.settings'},
            branches: <BranchRef>[
              BranchRef(id: 'branch-1', name: 'Sopocachi', code: 'C1'),
            ],
          ),
        ],
      );

      expect(
        find.text('Solo quien administra las sucursales puede cambiar esto.'),
        findsOneWidget,
      );
      final Switch sellsOnline = tester.widget<Switch>(
        inBranch('branch-1', find.byType(Switch)).first,
      );
      expect(sellsOnline.onChanged, isNull);
    });
  });

  test('a delivery branch that stops delivering is let go on save', () async {
    final StoreSettings store = RemoteStoreSettingsRepository.settingsFrom(
      storeDto(),
    );
    final _Recorder repository = _Recorder();

    await SaveStoreSettings(repository)(
      store.withBranch(store.branches.last.copyWith(deliveryEnabled: false)),
    );

    expect(repository.saved!.deliveryBranchId, isNull);
  });
}

final class _Recorder implements StoreSettingsRepository {
  StoreSettings? saved;

  @override
  Future<Result<StoreSettings>> getSettings() async =>
      Success<StoreSettings>(saved!);

  @override
  Future<Result<StoreSettings>> saveSettings(StoreSettings settings) async =>
      Success<StoreSettings>(saved = settings);
}
