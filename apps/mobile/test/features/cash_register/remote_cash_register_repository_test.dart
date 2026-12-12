import 'package:cumavi_pos_mobile/core/domain/payment_method.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/api/remote_cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_close_summary.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_register.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_session.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/repositories/cash_register_repository.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

final class _Session extends Fake implements SessionRepository {
  String? register = 'r1';

  @override
  BranchRef? get activeBranch =>
      const BranchRef(id: 'c1', name: 'Central', code: 'C1');

  @override
  String? get activeCashRegisterId => register;

  @override
  void selectCashRegister(String? cashRegisterId) => register = cashRegisterId;
}

/// A `CashSessionDto` like the backend's.
Map<String, Object?> sessionDto({bool closed = false}) => <String, Object?>{
  'id': 's1',
  'branchId': 'c1',
  'cashRegister': <String, Object?>{'id': 'r1', 'name': 'Caja 1'},
  'status': closed ? 'closed' : 'open',
  'openedAt': '2026-10-16T12:30:00.000Z',
  'openingAmount': 200,
  'openedBy': <String, Object?>{'id': 'u1', 'name': 'Ana Choque'},
  'closedAt': closed ? '2026-10-16T22:00:00.000Z' : null,
  'closedBy': closed ? <String, Object?>{'id': 'u2', 'name': 'Luis'} : null,
  'countedAmount': closed ? 260 : null,
  'expectedAmount': closed ? 270 : null,
  'difference': closed ? -10 : null,
  'closingNote': null,
  'snapshot': null,
};

Map<String, Object?> line(String id, String type, num amount) =>
    <String, Object?>{
      'methodId': id,
      'name': type == 'cash' ? 'Efectivo' : 'QR',
      'type': type,
      'isCash': type == 'cash',
      'amount': amount,
    };

String _route(RequestOptions request) =>
    '${request.method} ${request.uri.path.replaceFirst('/v1', '')}';

void main() {
  late _Session session;

  Future<(RemoteCashRegisterRepository, FakeAdapter)> repositoryWith(
    Object? Function(String route) data,
  ) async {
    session = _Session();
    final FakeAdapter adapter = FakeAdapter(
      (RequestOptions request) => ok(data(_route(request))),
    );
    return (
      RemoteCashRegisterRepository(
        client: await fakeClient(adapter),
        session: session,
      ),
      adapter,
    );
  }

  test('lists the branch registers with who has them open', () async {
    final (
      RemoteCashRegisterRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_) => <Object?>[
        <String, Object?>{
          'id': 'r1',
          'branchId': 'c1',
          'name': 'Caja 1',
          'isActive': true,
          'openSession': <String, Object?>{
            'id': 's1',
            'openedAt': '2026-10-16T12:30:00.000Z',
            'openedBy': <String, Object?>{'id': 'u1', 'name': 'Ana'},
          },
        },
        <String, Object?>{
          'id': 'r2',
          'branchId': 'c1',
          'name': 'Caja 2',
          'isActive': true,
          'openSession': null,
        },
      ],
    );

    final List<CashRegister> registers =
        (await repository.getRegisters()).valueOrNull!;

    expect(_route(adapter.requests.single), 'GET /branches/c1/cash-registers');
    expect(registers.first.openSession?.openedByName, 'Ana');
    expect(registers.last.isOpen, isFalse);
  });

  test(
    'a closed register has no current session; opening sends an id',
    () async {
      final (
        RemoteCashRegisterRepository repository,
        FakeAdapter adapter,
      ) = await repositoryWith(
        (String route) => route.startsWith('GET') ? null : sessionDto(),
      );

      expect((await repository.getCurrentSession()).valueOrNull, isNull);
      final CashSession opened = (await repository.openSession(
        openingAmount: 200,
      )).valueOrNull!;

      expect(opened.cashRegisterName, 'Caja 1');
      expect(opened.openedByName, 'Ana Choque');
      expect(adapter.requests.map(_route), <String>[
        'GET /cash-registers/r1/current-session',
        'POST /cash-sessions',
      ]);
      final RequestOptions open = adapter.requests.last;
      final Map<String, Object?> body = open.data as Map<String, Object?>;
      expect(open.headers['Idempotency-Key'], body['id']);
      expect(body['cashRegisterId'], 'r1');
      expect(body['openingAmount'], 200.0);
    },
  );

  test('without the expected amount the summary is a blind close', () async {
    final (RemoteCashRegisterRepository repository, _) = await repositoryWith(
      (String route) => route.endsWith('/summary')
          ? <String, Object?>{
              'session': sessionDto(),
              'openingAmount': 200,
              'sales': <String, Object?>{
                'count': 3,
                'byMethod': <Object?>[
                  line('m-cash', 'cash', 100),
                  line('m-qr', 'qr', 50),
                ],
              },
              'refunds': <String, Object?>{
                'count': 1,
                'byMethod': <Object?>[line('m-cash', 'cash', 30)],
              },
              'cashIn': 20,
              'cashOut': 20,
              'expectedAmount': null,
            }
          : sessionDto(),
    );

    final CashCloseSummary summary =
        (await repository.getCloseSummary()).valueOrNull!;

    expect(summary.isBlind, isTrue);
    expect(summary.differenceFor(250), isNull);
    expect(summary.sales.saleCount, 3);
    // Totals are net of refunds, like the demo's.
    expect(summary.sales.cashTotal, 70);
    expect(
      summary.sales.totalFor(
        const PaymentMethod(id: 'm-qr', name: 'QR', type: PaymentMethodType.qr),
      ),
      50,
    );
    expect(summary.sales.refundTotal, 30);
    expect(summary.cashIn, 20);
  });

  test('closing returns the difference worked out by the server', () async {
    final (
      RemoteCashRegisterRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (String route) =>
          route.endsWith('/close') ? sessionDto(closed: true) : sessionDto(),
    );

    final CashSession closed = (await repository.closeSession(
      const CloseCashSessionInput(countedAmount: 260, note: 'Faltan 10'),
    )).valueOrNull!;

    expect(closed.isOpen, isFalse);
    expect(closed.expectedAmount, 270);
    expect(closed.difference, -10);
    expect(closed.closedByName, 'Luis');
    final RequestOptions close = adapter.requests.last;
    expect(_route(close), 'POST /cash-sessions/s1/close');
    expect(close.headers['Idempotency-Key'], isNotNull);
    expect(close.data, <String, Object?>{
      'countedAmount': 260.0,
      'note': 'Faltan 10',
    });
  });

  test('manages registers of the active branch', () async {
    final (
      RemoteCashRegisterRepository repository,
      FakeAdapter adapter,
    ) = await repositoryWith(
      (_) => <String, Object?>{
        'id': 'r3',
        'branchId': 'c1',
        'name': 'Caja 3',
        'isActive': false,
      },
    );

    await repository.createRegister('Caja 3');
    await repository.updateRegister('r3', isActive: false);

    expect(adapter.requests.map(_route), <String>[
      'POST /branches/c1/cash-registers',
      'PATCH /cash-registers/r3',
    ]);
    expect(adapter.requests.last.data, <String, Object?>{'isActive': false});
  });
}
