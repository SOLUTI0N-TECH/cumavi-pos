import '../../../../core/error/exceptions.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../../sales/domain/entities/daily_sales_summary.dart';
import '../../../sales/domain/repositories/sales_repository.dart';
import '../../domain/entities/cash_close_summary.dart';
import '../../domain/entities/cash_register.dart';
import '../../domain/entities/cash_session.dart';
import '../../domain/repositories/cash_register_repository.dart';
import '../datasources/cash_register_data_source.dart';

/// The demo drawers. The close report is worked out here with the backend's
/// formula: opening + cash sales − cash refunds + cash in − cash out. The
/// demo's sales are not per register, so every open drawer sees them all.
final class CashRegisterRepositoryImpl implements CashRegisterRepository {
  const CashRegisterRepositoryImpl({
    required CashRegisterDataSource dataSource,
    required SessionRepository sessionRepository,
    required SalesRepository salesRepository,
  }) : _dataSource = dataSource,
       _sessionRepository = sessionRepository,
       _salesRepository = salesRepository;

  final CashRegisterDataSource _dataSource;
  final SessionRepository _sessionRepository;
  final SalesRepository _salesRepository;

  String get _branchId => _sessionRepository.activeBranch?.id ?? 'branch-1';

  @override
  Future<Result<List<CashRegister>>> getRegisters() =>
      guardApi(() => _dataSource.fetchRegisters(_branchId));

  @override
  String? get selectedRegisterId => _sessionRepository.activeCashRegisterId;

  @override
  void selectRegister(String? registerId) =>
      _sessionRepository.selectCashRegister(registerId);

  @override
  Future<Result<CashSession?>> getCurrentSession() => guardApi(_current);

  Future<CashSession?> _current() async {
    final String? registerId = selectedRegisterId;
    return registerId == null ? null : _dataSource.fetchOpenSession(registerId);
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
        return _dataSource.insertSession(
          registerId: registerId,
          openingAmount: openingAmount,
          openedByName: _sessionRepository.currentCashierName,
        );
      });

  @override
  Future<Result<CashCloseSummary>> getCloseSummary() => guardApi(() async {
    final (CashSession session, DailySalesSummary sales, double expected) =
        await _report();
    return CashCloseSummary(
      session: session,
      sales: sales,
      expectedAmount: _sessionRepository.can('cash.view_expected')
          ? expected
          : null,
    );
  });

  @override
  Future<Result<CashSession>> closeSession(CloseCashSessionInput input) =>
      guardApi(() async {
        final (CashSession session, _, double expected) = await _report();
        return _dataSource.closeSession(
          session.id,
          countedAmount: input.countedAmount,
          expectedAmount: expected,
          closedByName: _sessionRepository.currentCashierName,
          note: input.note,
        );
      });

  /// The open session, its sales and the cash it should hold.
  Future<(CashSession, DailySalesSummary, double)> _report() async {
    final CashSession? session = await _current();
    if (session == null) {
      throw const DataSourceException(FailureCode.cashSessionNotOpen);
    }
    final DailySalesSummary sales = switch (await _salesRepository
        .getSummarySince(session.openedAt)) {
      Success<DailySalesSummary>(:final DailySalesSummary value) => value,
      Failed<DailySalesSummary>(:final Failure failure) =>
        throw DataSourceException(failure.code),
    };
    return (session, sales, session.openingAmount + sales.cashTotal);
  }

  @override
  Future<Result<CashRegister>> createRegister(String name) => guardApi(
    () => _dataSource.insertRegister(branchId: _branchId, name: name),
  );

  @override
  Future<Result<CashRegister>> updateRegister(
    String id, {
    String? name,
    bool? isActive,
  }) => guardApi(
    () => _dataSource.updateRegister(id, name: name, isActive: isActive),
  );
}
