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
  );

  /// `CashSummaryDto` → [CashCloseSummary]. The server lists sales and
  /// refunds apart; the app's totals are net of refunds.
  static CashCloseSummary summary(Json json) {
    final CashSession open = session(json.obj('session'));
    final Json sales = json.obj('sales');
    final Json refunds = json.obj('refunds');
    final Map<PaymentMethod, double> sold = _byMethod(sales);
    final Map<PaymentMethod, double> refunded = _byMethod(refunds);
    final Map<PaymentMethod, double> net = <PaymentMethod, double>{...sold};
    refunded.forEach((PaymentMethod method, double amount) {
      net.update(
        method,
        (double total) => total - amount,
        ifAbsent: () => -amount,
      );
    });
    return CashCloseSummary(
      session: open,
      sales: DailySalesSummary(
        date: open.openedAt,
        saleCount: sales.integer('count'),
        soldUnits: 0,
        totalsByMethod: net,
        refundCount: refunds.integer('count'),
        refundsByMethod: refunded,
      ),
      cashIn: json.numberOrNull('cashIn') ?? 0,
      cashOut: json.numberOrNull('cashOut') ?? 0,
      expectedAmount: json.numberOrNull('expectedAmount'),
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
