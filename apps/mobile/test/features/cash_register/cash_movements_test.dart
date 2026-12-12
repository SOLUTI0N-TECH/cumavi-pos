import 'dart:io';

import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/entities/membership.dart';
import 'package:cumavi_pos_mobile/features/auth/domain/repositories/session_repository.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/api/remote_cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/datasources/in_memory_cash_register_data_source.dart';
import 'package:cumavi_pos_mobile/features/cash_register/data/repositories/cash_register_repository_impl.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_close_summary.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_movement.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/entities/cash_session.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/repositories/cash_register_repository.dart';
import 'package:cumavi_pos_mobile/features/cash_register/domain/usecases/cash_movement_usecases.dart';
import 'package:cumavi_pos_mobile/features/sales/data/datasources/in_memory_sales_data_source.dart';
import 'package:cumavi_pos_mobile/features/sales/data/repositories/sales_repository_impl.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

final class _Session extends Fake implements SessionRepository {
  @override
  BranchRef? get activeBranch =>
      const BranchRef(id: 'c1', name: 'Central', code: 'C1');

  @override
  String? get activeCashRegisterId => 'r1';
}

String _route(RequestOptions request) =>
    '${request.method} ${request.uri.path.replaceFirst('/v1', '')}';

void main() {
  group('in the demo', () {
    late CashRegisterRepository cash;

    setUp(() {
      final InMemorySessionStore session = InMemorySessionStore();
      cash = CashRegisterRepositoryImpl(
        dataSource: InMemoryCashRegisterDataSource(latency: Duration.zero),
        sessionRepository: session,
        salesRepository: SalesRepositoryImpl(
          dataSource: InMemorySalesDataSource(latency: Duration.zero),
          sessionRepository: session,
        ),
      );
    });

    Future<double> expected() async =>
        (await cash.getCloseSummary()).valueOrNull!.expectedAmount!;

    FailureCode? codeOf(Result<Object?> result) => result.failureOrNull?.code;

    test('money in and out moves the expected cash', () async {
      final RecordCashMovement record = RecordCashMovement(cash);
      final double before = await expected();

      await record(
        const CashMovementDraft(
          type: CashMovementType.cashIn,
          amount: 50,
          reason: CashMovementReason.changeFund,
        ),
      );
      final CashMovement out = (await record(
        const CashMovementDraft(
          type: CashMovementType.cashOut,
          amount: 30.555,
          reason: CashMovementReason.expense,
          description: '  Bolsas  ',
          photoPath: '/tmp/receipt.jpg',
        ),
      )).valueOrNull!;

      expect(out.amount, 30.56);
      expect(out.description, 'Bolsas');
      expect(out.userName, 'Carla Mamani');
      final CashCloseSummary summary =
          (await cash.getCloseSummary()).valueOrNull!;
      expect(summary.cashIn, 50);
      expect(summary.cashOut, 30.56);
      expect(summary.expectedAmount, closeTo(before + 50 - 30.56, 0.001));
      expect(
        (await GetCashMovements(cash)(const NoParams())).valueOrNull!
            .map((CashMovement m) => m.signedAmount),
        <double>[50, -30.56],
      );
    });

    test('reasons go with their kind; amounts above zero', () async {
      final RecordCashMovement record = RecordCashMovement(cash);

      expect(
        codeOf(
          await record(
            const CashMovementDraft(
              type: CashMovementType.cashIn,
              amount: 10,
              reason: CashMovementReason.expense,
            ),
          ),
        ),
        FailureCode.invalidCashMovementReason,
      );
      expect(
        codeOf(
          await record(
            const CashMovementDraft(
              type: CashMovementType.cashOut,
              amount: 0,
              reason: CashMovementReason.withdrawal,
            ),
          ),
        ),
        FailureCode.invalidCashMovementAmount,
      );
    });

    test('more cannot go out than the drawer holds', () async {
      final double available = await expected();

      final Result<CashMovement> result = await RecordCashMovement(cash)(
        CashMovementDraft(
          type: CashMovementType.cashOut,
          amount: available + 1,
          reason: CashMovementReason.withdrawal,
        ),
      );

      expect(codeOf(result), FailureCode.insufficientCash);
      expect(result.failureOrNull?.detail, available.toStringAsFixed(2));
    });

    test('the history lists the closes, the newest first', () async {
      final double counted = await expected() - 5;
      await cash.closeSession(CloseCashSessionInput(countedAmount: counted));

      final List<CashSession> sessions = (await GetCashSessionPage(cash)(null))
          .valueOrNull!
          .items;

      expect(sessions.map((CashSession s) => s.id), <String>[
        'cash-1',
        'cash-seed-1',
        'cash-seed-2',
      ]);
      expect(sessions.first.difference, closeTo(-5, 0.001));
      expect(sessions.first.snapshot, isNotNull);
      expect(sessions[1].difference, -10);
      expect(
        (await GetCashSession(cash)('cash-seed-1')).valueOrNull?.closingNote,
        'Faltan 10: cambio mal dado',
      );
    });
  });

  group('against the API', () {
    late Directory dir;

    setUpAll(() => dir = Directory.systemTemp.createTempSync('cumavi-cash'));
    tearDownAll(() {
      try {
        dir.deleteSync(recursive: true);
      } on FileSystemException {
        // Windows may still hold the uploaded file for a moment.
      }
    });

    Map<String, Object?> sessionDto({Object? snapshot}) => <String, Object?>{
      'id': 's1',
      'cashRegister': <String, Object?>{'id': 'r1', 'name': 'Caja 1'},
      'openedAt': '2026-10-16T12:30:00.000Z',
      'openingAmount': 200,
      'openedBy': <String, Object?>{'id': 'u1', 'name': 'Ana'},
      'closedAt': snapshot == null ? null : '2026-10-16T22:00:00.000Z',
      'closedBy': null,
      'countedAmount': null,
      'expectedAmount': null,
      'difference': null,
      'closingNote': null,
      'snapshot': snapshot,
    };

    Map<String, Object?> movementDto() => <String, Object?>{
      'id': 'mv1',
      'sessionId': 's1',
      'type': 'out',
      'amount': 30,
      'reason': 'supplierPayment',
      'description': 'Bolsas',
      'photoUrl': 'https://files.test/r.jpg',
      'userId': 'u1',
      'userName': 'Ana',
      'createdAt': '2026-10-16T15:00:00.000Z',
    };

    Future<(RemoteCashRegisterRepository, FakeAdapter)> repositoryWith(
      Object? Function(String route) data,
    ) async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(data(_route(request))),
      );
      return (
        RemoteCashRegisterRepository(
          client: await fakeClient(adapter),
          session: _Session(),
        ),
        adapter,
      );
    }

    test('uploads the receipt, then records the movement with it', () async {
      final (
        RemoteCashRegisterRepository repository,
        FakeAdapter adapter,
      ) = await repositoryWith(
        (String route) => switch (route) {
          'GET /cash-registers/r1/current-session' => sessionDto(),
          'POST /cash-movements/photos' => <String, Object?>{'id': 'f9'},
          _ => movementDto(),
        },
      );
      final String photo = (File(
        '${dir.path}/receipt.jpg',
      )..writeAsBytesSync(<int>[1])).path;

      final CashMovement movement = (await repository.recordMovement(
        CashMovementDraft(
          type: CashMovementType.cashOut,
          amount: 30,
          reason: CashMovementReason.supplierPayment,
          description: 'Bolsas',
          photoPath: photo,
        ),
      )).valueOrNull!;

      expect(movement.reason, CashMovementReason.supplierPayment);
      expect(movement.photoUrl, 'https://files.test/r.jpg');
      expect(adapter.requests.map(_route), <String>[
        'GET /cash-registers/r1/current-session',
        'POST /cash-movements/photos',
        'POST /cash-sessions/s1/movements',
      ]);
      final RequestOptions post = adapter.requests.last;
      final Map<String, Object?> body = post.data as Map<String, Object?>;
      expect(post.headers['Idempotency-Key'], body['id']);
      expect(body, <String, Object?>{
        'id': body['id'],
        'type': 'out',
        'amount': 30.0,
        'reason': 'supplierPayment',
        'description': 'Bolsas',
        'photoFileId': 'f9',
      });
    });

    test('pages the closes and maps what each one moved', () async {
      final (
        RemoteCashRegisterRepository repository,
        FakeAdapter adapter,
      ) = await repositoryWith(
        (_) => <String, Object?>{
          'items': <Object?>[
            sessionDto(
              snapshot: <String, Object?>{
                'sales': <String, Object?>{
                  'count': 2,
                  'byMethod': <Object?>[
                    <String, Object?>{
                      'methodId': 'm-cash',
                      'name': 'Efectivo',
                      'type': 'cash',
                      'isCash': true,
                      'amount': 100,
                    },
                  ],
                },
                'refunds': <String, Object?>{
                  'count': 0,
                  'byMethod': <Object?>[],
                },
                'cashIn': 0,
                'cashOut': 30,
              },
            ),
          ],
          'nextCursor': 'c2',
        },
      );

      final CashSessionPage page = (await repository.getSessionPage(
        cursor: 'c1',
      )).valueOrNull!;

      expect(page.hasMore, isTrue);
      expect(page.items.single.snapshot?.sales.cashTotal, 100);
      expect(page.items.single.snapshot?.cashOut, 30);
      expect(adapter.requests.single.uri.queryParameters, <String, String>{
        'cursor': 'c1',
        'limit': '20',
      });
    });
  });
}
