import 'package:bloc_test/bloc_test.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/l10n/l10n.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/activity/data/activity_repositories.dart';
import 'package:cumavi_pos_mobile/features/activity/domain/activity.dart';
import 'package:cumavi_pos_mobile/features/activity/presentation/activity_cubit.dart';
import 'package:cumavi_pos_mobile/features/activity/presentation/activity_screen.dart';
import 'package:dio/dio.dart';
import 'package:flutter/widgets.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

Map<String, Object?> _log(String id, String action, {Object? user}) =>
    <String, Object?>{
      'id': id,
      'action': action,
      'entity': 'sale',
      'entityId': 'sale-1',
      'data': <String, Object?>{'number': 42, 'reason': 'Cobró dos veces'},
      'user': user,
      'createdAt': '2026-12-09T14:30:00.000Z',
    };

/// Two pages: `a1, a2` then `a3`.
final class _PagedRepository implements ActivityRepository {
  final List<String> calls = <String>[];

  @override
  Future<Result<ActivityPage>> list({
    ActivityFilter filter = ActivityFilter.all,
    String? cursor,
  }) async {
    calls.add('${filter.name} ${cursor ?? '-'}');
    ActivityEntry entry(String id) => ActivityEntry(
      id: id,
      action: 'sale.cancelled',
      entity: 'sale',
      createdAt: DateTime(2026, 12, 9),
    );
    if (filter == ActivityFilter.access) {
      return const Failed<ActivityPage>(
        UnexpectedFailure(FailureCode.permissionDenied),
      );
    }
    return Success<ActivityPage>(
      cursor == null
          ? ActivityPage(
              items: <ActivityEntry>[entry('a1'), entry('a2')],
              nextCursor: 'c2',
            )
          : ActivityPage(items: <ActivityEntry>[entry('a3')]),
    );
  }
}

void main() {
  group('RemoteActivityRepository', () {
    test('asks for the filter\'s actions and maps who did it', () async {
      final FakeAdapter adapter = FakeAdapter(
        (_) => ok(<String, Object?>{
          'items': <Object?>[
            _log(
              'l1',
              'sale.cancelled',
              user: <String, Object?>{'id': 'u1', 'name': 'Lucía Condori'},
            ),
            _log('l2', 'auth.pin_failed'),
          ],
          'nextCursor': 'next',
        }),
      );
      final RemoteActivityRepository repository = RemoteActivityRepository(
        await fakeClient(adapter),
      );

      final ActivityPage page = (await repository.list(
        filter: ActivityFilter.cash,
        cursor: 'abc',
      )).valueOrNull!;

      final RequestOptions request = adapter.requests.single;
      expect(request.path, endsWith('/audit-logs'));
      expect(request.queryParameters, <String, Object?>{
        'limit': 30,
        'action': 'cash.*,cash_session.*',
        'cursor': 'abc',
      });
      expect(page.nextCursor, 'next');
      expect(page.items.first.userName, 'Lucía Condori');
      expect(page.items.first.detail, '#0042');
      expect(page.items.last.userName, isNull);
    });

    test('"Todo" sends no action filter', () async {
      final FakeAdapter adapter = FakeAdapter(
        (_) => ok(<String, Object?>{'items': <Object?>[], 'nextCursor': null}),
      );
      await RemoteActivityRepository(await fakeClient(adapter)).list();
      expect(adapter.requests.single.queryParameters, <String, Object?>{
        'limit': 30,
      });
    });
  });

  group('ActivityFilter', () {
    test('matches whole resources', () {
      expect(
        ActivityFilter.cash.matches('cash_session.closed_with_difference'),
        isTrue,
      );
      expect(ActivityFilter.cash.matches('sale.cancelled'), isFalse);
      expect(ActivityFilter.team.matches('role.updated'), isTrue);
      expect(ActivityFilter.all.matches('anything.new'), isTrue);
      expect(ActivityFilter.purchases.matches('purchase.paid'), isTrue);
      expect(ActivityFilter.purchases.matches('supplier.created'), isTrue);
      expect(ActivityFilter.purchases.matches('product.archived'), isFalse);
    });

    test('purchases read as sentences', () {
      final AppLocalizations l10n = lookupAppLocalizations(const Locale('es'));
      ActivityEntry entry(String action) => ActivityEntry(
        id: action,
        action: action,
        entity: 'purchase_order',
        createdAt: DateTime(2026, 12, 9),
        userName: 'Ana',
      );

      expect(
        activitySentence(l10n, entry('purchase.paid')),
        'Ana registró un pago a un proveedor',
      );
      expect(
        activitySentence(l10n, entry('purchase.closed')),
        'Ana cerró una compra con pendientes',
      );
      expect(
        activitySentence(l10n, entry('supplier.deactivated')),
        'Ana desactivó un proveedor',
      );
    });
  });

  test('the demo log filters by type', () async {
    final InMemoryActivityRepository repository = InMemoryActivityRepository(
      latency: Duration.zero,
    );
    final List<ActivityEntry> all =
        (await repository.list()).valueOrNull!.items;
    final List<ActivityEntry> access = (await repository.list(
      filter: ActivityFilter.access,
    )).valueOrNull!.items;

    expect(all.length, greaterThan(access.length));
    expect(
      access.map((ActivityEntry e) => e.action),
      everyElement(startsWith('auth.')),
    );
  });

  group('ActivityCubit', () {
    late _PagedRepository repository;

    ActivityCubit build() {
      repository = _PagedRepository();
      return ActivityCubit(getActivityPage: GetActivityPage(repository));
    }

    blocTest<ActivityCubit, ActivityState>(
      'loads, continues with the cursor and starts over with a filter',
      build: build,
      act: (ActivityCubit cubit) async {
        await cubit.load();
        await cubit.loadMore();
        await cubit.loadMore(); // nothing more
        await cubit.load(filter: ActivityFilter.sales);
      },
      verify: (ActivityCubit cubit) {
        expect(repository.calls, <String>['all -', 'all c2', 'sales -']);
        expect(cubit.state.filter, ActivityFilter.sales);
        expect(cubit.state.entries.map((ActivityEntry e) => e.id), <String>[
          'a1',
          'a2',
        ]);
      },
    );

    blocTest<ActivityCubit, ActivityState>(
      'a failure keeps the chip',
      build: build,
      act: (ActivityCubit cubit) => cubit.load(filter: ActivityFilter.access),
      verify: (ActivityCubit cubit) {
        expect(cubit.state.status, ActivityStatus.failure);
        expect(cubit.state.filter, ActivityFilter.access);
        expect(cubit.state.failure?.code, FailureCode.permissionDenied);
      },
    );
  });
}
