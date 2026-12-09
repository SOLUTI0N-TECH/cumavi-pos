import 'dart:convert';

import 'package:bloc_test/bloc_test.dart';
import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/network/api_client.dart';
import 'package:cumavi_pos_mobile/core/network/api_session.dart';
import 'package:cumavi_pos_mobile/core/network/token_store.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/data/device_lock_store.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/data/quick_switch_repositories.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/domain/quick_switch.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/device_lock.dart';
import 'package:cumavi_pos_mobile/features/quick_switch/presentation/quick_switch_cubit.dart';
import 'package:cumavi_pos_mobile/features/team/data/team_repositories.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

/// Records what reaches the repository.
final class _RecordingRepository implements QuickSwitchRepository {
  final List<String> calls = <String>[];

  @override
  Future<Result<List<PinUser>>> users() async =>
      const Success<List<PinUser>>(<PinUser>[
        PinUser(membershipId: 'm1', name: 'Carla Mamani', roleName: 'Admin'),
        PinUser(membershipId: 'm2', name: 'Lucía Condori', roleName: 'Cajero'),
      ]);

  @override
  Future<Result<void>> switchTo(String membershipId, String pin) async {
    calls.add('switch $membershipId $pin');
    if (pin != '2580') {
      return const Failed<void>(
        ValidationFailure(
          FailureCode.invalidPin,
          details: <String, Object?>{'attemptsLeft': 4},
        ),
      );
    }
    return const Success<void>(null);
  }

  @override
  Future<Result<void>> setPin({
    required String pin,
    required String currentPassword,
  }) async {
    calls.add('set $pin $currentPassword');
    return const Success<void>(null);
  }
}

void main() {
  group('PinRules', () {
    test('4 to 6 digits that are not a ladder nor repeated', () {
      for (final String pin in <String>['2580', '482915', '1357', '90210']) {
        expect(PinRules.isAcceptable(pin), isTrue, reason: pin);
      }
      for (final String pin in <String>[
        '123',
        '1234567',
        '12a4',
        '1111',
        '1234',
        '9876',
        '456789',
      ]) {
        expect(PinRules.isAcceptable(pin), isFalse, reason: pin);
      }
    });
  });

  group('SetPin', () {
    test('checks the PIN, the confirmation and the password first', () async {
      final _RecordingRepository repository = _RecordingRepository();
      final SetPin setPin = SetPin(repository);

      Future<FailureCode?> codeOf(PinChange change) async =>
          (await setPin(change)).failureOrNull?.code;

      expect(
        await codeOf((pin: '1234', confirmation: '1234', currentPassword: 'x')),
        FailureCode.weakPin,
      );
      expect(
        await codeOf((pin: '2580', confirmation: '2581', currentPassword: 'x')),
        FailureCode.pinMismatch,
      );
      expect(
        await codeOf((pin: '2580', confirmation: '2580', currentPassword: '')),
        FailureCode.currentPasswordInvalid,
      );
      expect(repository.calls, isEmpty);

      expect(
        await codeOf((
          pin: '2580',
          confirmation: '2580',
          currentPassword: 'secreta1',
        )),
        isNull,
      );
      expect(repository.calls, <String>['set 2580 secreta1']);
    });
  });

  group('RemoteQuickSwitchRepository', () {
    late FakeAdapter adapter;
    late ApiSession session;
    late RemoteQuickSwitchRepository repository;

    Future<void> setUp(Handler handler) async {
      adapter = FakeAdapter(handler);
      session = ApiSession(
        baseUrl: 'http://api.test',
        store: InMemoryTokenStore(),
      );
      await session.start(sessionDto('a1'));
      await session.setContext(
        businessId: 'b1',
        branchId: 'c1',
        cashRegisterId: 'r1',
      );
      repository = RemoteQuickSwitchRepository(
        client: ApiClient(
          baseUrl: 'http://api.test',
          session: session,
          dio: dioWith(adapter),
        ),
        session: session,
        store: InMemorySessionStore(),
      );
    }

    test('lists who can take the phone', () async {
      await setUp(
        (_) => ok(<Object?>[
          <String, Object?>{
            'membershipId': 'm2',
            'userId': 'u2',
            'name': 'Lucía Condori',
            'roleName': 'Cajero',
            'isCurrent': false,
          },
        ]),
      );

      final List<PinUser> users = (await repository.users()).valueOrNull!;

      expect(adapter.requests.single.path, endsWith('/auth/pin-switch/users'));
      expect(adapter.requests.single.headers['x-branch-id'], 'c1');
      expect(users.single.name, 'Lucía Condori');
      expect(users.single.initials, 'LC');
    });

    test('a switch starts the other user\'s session in the same '
        'business, branch and register', () async {
      await setUp(
        (_) => ok(<String, Object?>{
          ...sessionDto('a2'),
          'user': <String, Object?>{'id': 'u2', 'displayName': 'Lucía'},
        }),
      );

      final Result<void> result = await repository.switchTo('m2', '2580');

      expect(result.failureOrNull, isNull);
      final RequestOptions request = adapter.requests.single;
      expect(request.method, 'POST');
      expect(request.path, endsWith('/auth/pin-switch'));
      expect(jsonDecode(jsonEncode(request.data)), <String, Object?>{
        'membershipId': 'm2',
        'pin': '2580',
      });
      expect(session.accessToken, 'a2');
      expect(session.userId, 'u2');
      expect(session.businessId, 'b1');
      expect(session.branchId, 'c1');
      expect(session.cashRegisterId, 'r1');
    });

    test('a locked PIN keeps the wait and the session', () async {
      await setUp(
        (_) => json(423, <String, Object?>{
          'ok': false,
          'code': 'pinLocked',
          'message': 'locked',
          'details': <String, Object?>{'retryAfterSeconds': 840},
        }),
      );

      final Failure? failure = (await repository.switchTo(
        'm2',
        '0000',
      )).failureOrNull;

      expect(failure?.code, FailureCode.pinLocked);
      expect(failure?.details?['retryAfterSeconds'], 840);
      expect(session.accessToken, 'a1');
    });
  });

  group('the demo switch', () {
    late InMemorySessionStore session;
    late InMemoryQuickSwitchRepository repository;

    setUp(() {
      session = InMemorySessionStore();
      repository = InMemoryQuickSwitchRepository(
        session: session,
        team: InMemoryTeamRepository(session: session, latency: Duration.zero),
        latency: Duration.zero,
      );
    });

    test('Lucía takes the phone with her PIN and her role', () async {
      final List<PinUser> users = (await repository.users()).valueOrNull!;
      final PinUser lucia = users.firstWhere(
        (PinUser u) => u.name.startsWith('Lucía'),
      );
      expect(
        users.where((PinUser u) => u.isCurrent).single.name,
        startsWith('Carla'),
      );

      final Result<void> result = await repository.switchTo(
        lucia.membershipId,
        InMemoryQuickSwitchRepository.demoPin,
      );

      expect(result.failureOrNull, isNull);
      expect(session.currentUser?.fullName, 'Lucía Condori');
      expect(session.can('sale.create'), isTrue);
      expect(session.can('member.view'), isFalse);
      expect(session.activeBranch, isNotNull);
    });

    test('5 wrong PINs lock that person for a while', () async {
      Failure? failure;
      for (int i = 0; i < 4; i++) {
        failure = (await repository.switchTo(
          'member-cashier',
          '9999',
        )).failureOrNull;
      }
      expect(failure?.code, FailureCode.invalidPin);
      expect(failure?.details?['attemptsLeft'], 1);

      failure = (await repository.switchTo(
        'member-cashier',
        '9999',
      )).failureOrNull;
      expect(failure?.code, FailureCode.pinLocked);

      // Even the right PIN waits.
      failure = (await repository.switchTo(
        'member-cashier',
        InMemoryQuickSwitchRepository.demoPin,
      )).failureOrNull;
      expect(failure?.code, FailureCode.pinLocked);
      expect(session.currentUser?.id, InMemorySessionStore.demoUser.id);
    });
  });

  group('QuickSwitchCubit', () {
    QuickSwitchCubit build() {
      final _RecordingRepository repository = _RecordingRepository();
      return QuickSwitchCubit(
        getPinUsers: GetPinUsers(repository),
        switchUser: SwitchUser(repository),
      );
    }

    const PinUser lucia = PinUser(
      membershipId: 'm2',
      name: 'Lucía Condori',
      roleName: 'Cajero',
    );

    blocTest<QuickSwitchCubit, QuickSwitchState>(
      'the right PIN switches',
      build: build,
      act: (QuickSwitchCubit cubit) async {
        await cubit.load();
        cubit.select(lucia);
        for (final int digit in <int>[2, 5, 8, 0]) {
          cubit.typeDigit(digit);
        }
        await cubit.submit();
      },
      verify: (QuickSwitchCubit cubit) {
        expect(cubit.state.users, hasLength(2));
        expect(cubit.state.switched, isTrue);
      },
    );

    blocTest<QuickSwitchCubit, QuickSwitchState>(
      'a wrong PIN clears the dots and says how many tries are left',
      build: build,
      act: (QuickSwitchCubit cubit) async {
        cubit.select(lucia);
        for (final int digit in <int>[1, 3, 5, 7]) {
          cubit.typeDigit(digit);
        }
        cubit
          ..erase()
          ..typeDigit(9);
        await cubit.submit();
      },
      verify: (QuickSwitchCubit cubit) {
        expect(cubit.state.switched, isFalse);
        expect(cubit.state.pin, isEmpty);
        expect(cubit.state.failure?.code, FailureCode.invalidPin);
        expect(cubit.state.failure?.details?['attemptsLeft'], 4);
      },
    );

    blocTest<QuickSwitchCubit, QuickSwitchState>(
      'no more than 6 digits and nothing to submit under 4',
      build: build,
      act: (QuickSwitchCubit cubit) {
        cubit
          ..select(lucia)
          ..typeDigit(1)
          ..typeDigit(2);
        expect(cubit.state.canSubmit, isFalse);
        for (int i = 0; i < 8; i++) {
          cubit.typeDigit(3);
        }
      },
      verify: (QuickSwitchCubit cubit) {
        expect(cubit.state.pin, '123333');
        expect(cubit.state.canSubmit, isTrue);
      },
    );
  });

  group('DeviceLock', () {
    test('the lock and the idle time survive a restart', () async {
      final InMemoryDeviceLockStore store = InMemoryDeviceLockStore();
      final DeviceLock lock = DeviceLock(store);
      await lock.setAutoLock(5);
      await lock.lock();

      final DeviceLock restarted = DeviceLock(store);
      await restarted.restore();

      expect(restarted.isLocked, isTrue);
      expect(restarted.autoLockMinutes, 5);

      await restarted.unlock();
      expect((await store.read()).locked, isFalse);
    });
  });

  test('GetPinUsers asks the repository', () async {
    final Result<List<PinUser>> users = await GetPinUsers(
      _RecordingRepository(),
    )(const NoParams());
    expect(users.valueOrNull, hasLength(2));
  });
}
