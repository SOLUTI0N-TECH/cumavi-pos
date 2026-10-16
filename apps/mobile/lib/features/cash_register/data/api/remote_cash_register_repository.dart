import '../../../../core/domain/payment_method.dart';
import '../../../../core/error/exceptions.dart';
import '../../../../core/network/api_client.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/network/json.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../../payment_methods/data/remote_payment_method_repository.dart';
import '../../../sales/domain/entities/daily_sales_summary.dart';
import '../../domain/entities/cash_close_summary.dart';
import '../../domain/entities/cash_movement.dart';
import '../../domain/entities/cash_register.dart';
import '../../domain/entities/cash_session.dart';
import '../../domain/repositories/cash_register_repository.dart';

/// [CashRegisterRepository] against the backend: the registers of the
/// active branch, and the sessions and close of the chosen one. The server
/// works out the expected cash and leaves it out (`null`) for who closes
/// blind.
final class RemoteCashRegisterRepository implements CashRegisterRepository {
  RemoteCashRegisterRepository({
    required ApiClient client,
    required SessionRepository session,
  }) : _client = client,
       _session = session;

  final ApiClient _client;
  final SessionRepository _session;

  String get _branchId {
    final String? id = _session.activeBranch?.id;
    if (id == null) throw const DataSourceException(FailureCode.branchRequired);
    return id;
  }

  @override
  Future<Result<List<CashRegister>>> getRegisters() => guardApi(() async {
    final Object? data = await _client.get(
      '/branches/$_branchId/cash-registers',
    );
    return <CashRegister>[
      for (final Json item in jsonList(data)) register(item),
    ];
  });

  @override
  String? get selectedRegisterId => _session.activeCashRegisterId;

  @override
  void selectRegister(String? registerId) =>
      _session.selectCashRegister(registerId);

  @override
  Future<Result<CashSession?>> getCurrentSession() => guardApi(_current);

  Future<CashSession?> _current() async {
    final String? registerId = selectedRegisterId;
    if (registerId == null) return null;
    final Object? data = await _client.get(
      '/cash-registers/$registerId/current-session',
    );
    return data == null ? null : session(data as Json);
  }

  Future<CashSession> _open() async {
    final CashSession? current = await _current();
    if (current == null) {
      throw const DataSourceException(FailureCode.cashSessionNotOpen);
    }
    return current;
  }

  @override
  Future<Result<bool>> hasOpenSession() =>
      guardApi(() async => await _current() != null);

  @override
  Future<Result<CashSession>> openSession({required double openingAmount}) =>
      guardApi(() async {
        final String? registerId = selectedRegisterId;
        if (registerId == null) {
          throw const DataSourceException(FailureCode.cashRegisterNotFound);
        }
        final String id = ApiClient.newId();
        final Json data = await _client.post(
          '/cash-sessions',
          body: <String, Object?>{
            'id': id,
            'cashRegisterId': registerId,
            'openingAmount': openingAmount,
          },
          idempotencyKey: id,
        ) as Json;
        return session(data);
      });

  @override
  Future<Result<CashCloseSummary>> getCloseSummary() => guardApi(() async {
    final CashSession open = await _open();
    final Json data =
        await _client.get('/cash-sessions/${open.id}/summary') as Json;
    return summary(data);
  });

  @override
  Future<Result<CashSession>> closeSession(CloseCashSessionInput input) =>
      guardApi(() async {
        final CashSession open = await _open();
        final Json data = await _client.post(
          '/cash-sessions/${open.id}/close',
          body: <String, Object?>{
            'countedAmount': input.countedAmount,
            'note': ?input.note,
          },
          // A retry gets the same close instead of "not open".
          idempotencyKey: ApiClient.newId(),
        ) as Json;
        return session(data);
      });

  @override
  Future<Result<CashRegister>> createRegister(String name) =>
      guardApi(() async {
        final Json data = await _client.post(
          '/branches/$_branchId/cash-registers',
          body: <String, Object?>{'name': name},
        ) as Json;
        return register(data);
      });

  @override
  Future<Result<CashRegister>> updateRegister(
    String id, {
    String? name,
    bool? isActive,
  }) => guardApi(() async {
    final Json data = await _client.patch(
      '/cash-registers/$id',
      body: <String, Object?>{'name': ?name, 'isActive': ?isActive},
    ) as Json;
    return register(data);
  });

  @override
  Future<Result<CashMovement>> recordMovement(CashMovementDraft draft) =>
      guardApi(() async {
        final CashSession open = await _open();
        // The receipt's photo goes first; the movement points at it.
        final String? photoPath = draft.photoPath;
        final String? photoFileId = photoPath == null
            ? null
            : (await _client.upload(
                '/cash-movements/photos',
                filePath: photoPath,
              ) as Json).str('id');
        final String id = ApiClient.newId();
        final Json data = await _client.post(
          '/cash-sessions/${open.id}/movements',
          body: <String, Object?>{
            'id': id,
            'type': draft.type.apiName,
            'amount': draft.amount,
            'reason': draft.reason.name,
            'description': ?draft.description,
            'photoFileId': ?photoFileId,
          },
          idempotencyKey: id,
        ) as Json;
        return movement(data);
      });

  @override
  Future<Result<List<CashMovement>>> getMovements() => guardApi(() async {
    final CashSession? open = await _current();
    if (open == null) return const <CashMovement>[];
    final Object? data = await _client.get(
      '/cash-sessions/${open.id}/movements',
    );
    return <CashMovement>[
      for (final Json item in jsonList(data)) movement(item),
    ];
  });

  @override
  Future<Result<CashSessionPage>> getSessionPage({String? cursor}) =>
      guardApi(() async {
        final Json data = await _client.get(
          '/cash-sessions',
          query: <String, Object?>{'cursor': cursor, 'limit': 20},
        ) as Json;
        return CashSessionPage(
          items: <CashSession>[
            for (final Json item in data.list('items')) session(item),
          ],
          nextCursor: data.strOrNull('nextCursor'),
        );
      });

  @override
  Future<Result<CashSession>> getSession(String id) => guardApi(
    () async => session(await _client.get('/cash-sessions/$id') as Json),
  );

  /// `CashMovementDto` → [CashMovement].
  static CashMovement movement(Json json) => CashMovement(
    id: json.str('id'),
    type: json.str('type') == 'in'
        ? CashMovementType.cashIn
        : CashMovementType.cashOut,
    amount: json.number('amount'),
    reason:
        CashMovementReason.values.asNameMap()[json.str('reason')] ??
        CashMovementReason.other,
    description: json.strOrNull('description'),
    photoUrl: json.strOrNull('photoUrl'),
    userName: json.str('userName'),
    createdAt: json.date('createdAt'),
  );

  /// `CashRegisterDto` → [CashRegister].
  static CashRegister register(Json json) {
    final Json? open = json.objOrNull('openSession');
    return CashRegister(
      id: json.str('id'),
      branchId: json.str('branchId'),
      name: json.str('name'),
      isActive: json['isActive'] != false,
      openSession: open == null
          ? null
          : OpenSessionRef(
              id: open.str('id'),
              openedAt: open.date('openedAt'),
              openedByName: open.obj('openedBy').str('name'),
            ),
    );
  }

  /// `CashSessionDto` → [CashSession].
  static CashSession session(Json json) => CashSession(
    id: json.str('id'),
    cashRegisterId: json.obj('cashRegister').str('id'),
    cashRegisterName: json.obj('cashRegister').str('name'),
    openedAt: json.date('openedAt'),
    openingAmount: json.number('openingAmount'),
    openedByName: json.obj('openedBy').str('name'),
    closedAt: json.dateOrNull('closedAt'),
    closedByName: json.objOrNull('closedBy')?.str('name'),
    countedAmount: json.numberOrNull('countedAmount'),
    expectedAmount: json.numberOrNull('expectedAmount'),
    difference: json.numberOrNull('difference'),
    closingNote: json.strOrNull('closingNote'),
    snapshot: switch (json.objOrNull('snapshot')) {
      final Json snapshot => CashSnapshot(
        sales: _sales(
          date: json.date('openedAt'),
          sales: snapshot.obj('sales'),
          refunds: snapshot.obj('refunds'),
        ),
        cashIn: snapshot.numberOrNull('cashIn') ?? 0,
        cashOut: snapshot.numberOrNull('cashOut') ?? 0,
      ),
      null => null,
    },
  );

  /// `CashSummaryDto` → [CashCloseSummary]. The server lists sales and
  /// refunds apart; the app's totals are net of refunds.
  static CashCloseSummary summary(Json json) {
    final CashSession open = session(json.obj('session'));
    return CashCloseSummary(
      session: open,
      sales: _sales(
        date: open.openedAt,
        sales: json.obj('sales'),
        refunds: json.obj('refunds'),
      ),
      cashIn: json.numberOrNull('cashIn') ?? 0,
      cashOut: json.numberOrNull('cashOut') ?? 0,
      expectedAmount: json.numberOrNull('expectedAmount'),
    );
  }

  /// Sales and refunds by method as a [DailySalesSummary] net of refunds.
  static DailySalesSummary _sales({
    required DateTime date,
    required Json sales,
    required Json refunds,
  }) {
    final Map<PaymentMethod, double> refunded = _byMethod(refunds);
    final Map<PaymentMethod, double> net = _byMethod(sales);
    refunded.forEach((PaymentMethod method, double amount) {
      net.update(
        method,
        (double total) => total - amount,
        ifAbsent: () => -amount,
      );
    });
    return DailySalesSummary(
      date: date,
      saleCount: sales.integer('count'),
      soldUnits: 0,
      totalsByMethod: net,
      refundCount: refunds.integer('count'),
      refundsByMethod: refunded,
    );
  }

  static Map<PaymentMethod, double> _byMethod(Json totals) =>
      <PaymentMethod, double>{
        for (final Json line in totals.list('byMethod'))
          PaymentMethod(
            id: line.str('methodId'),
            name: line.str('name'),
            type: RemotePaymentMethodRepository.typeOf(line.str('type')),
          ): line.number(
            'amount',
          ),
      };
}
