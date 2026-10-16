import '../../../../core/error/exceptions.dart';
import '../../../../core/error/failure.dart';
import '../../../../core/network/api_guard.dart';
import '../../../../core/utils/result.dart';
import '../../../auth/domain/repositories/session_repository.dart';
import '../../../sales/domain/entities/daily_sales_summary.dart';
import '../../../sales/domain/repositories/sales_repository.dart';
import '../../domain/entities/cash_close_summary.dart';
import '../../domain/entities/cash_movement.dart';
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

  /// Sessions per history page.
  static const int pageSize = 20;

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
    final CashCloseSummary report = await _report();
    return _sessionRepository.can('cash.view_expected')
        ? report
        : CashCloseSummary(
            session: report.session,
            sales: report.sales,
            cashIn: report.cashIn,
            cashOut: report.cashOut,
          );
  });

  @override
  Future<Result<CashSession>> closeSession(CloseCashSessionInput input) =>
      guardApi(() async {
        final CashCloseSummary report = await _report();
        return _dataSource.closeSession(
          report.session.id,
          countedAmount: input.countedAmount,
          expectedAmount: report.expectedAmount!,
          closedByName: _sessionRepository.currentCashierName,
          snapshot: CashSnapshot(
            sales: report.sales,
            cashIn: report.cashIn,
            cashOut: report.cashOut,
          ),
          note: input.note,
        );
      });

  /// The open session's report, always with the expected cash.
  Future<CashCloseSummary> _report() async {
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
    double cashIn = 0;
    double cashOut = 0;
    for (final CashMovement movement in await _dataSource.fetchMovements(
      session.id,
    )) {
      if (movement.type == CashMovementType.cashIn) {
        cashIn += movement.amount;
      } else {
        cashOut += movement.amount;
      }
    }
    return CashCloseSummary(
      session: session,
      sales: sales,
      cashIn: cashIn,
      cashOut: cashOut,
      expectedAmount:
          session.openingAmount + sales.cashTotal + cashIn - cashOut,
    );
  }

  @override
  Future<Result<CashMovement>> recordMovement(CashMovementDraft draft) =>
      guardApi(() async {
        final CashCloseSummary report = await _report();
        final double available = report.expectedAmount!;
        if (draft.type == CashMovementType.cashOut &&
            draft.amount > available + 0.001) {
          throw DataSourceException(
            FailureCode.insufficientCash,
            detail: available.toStringAsFixed(2),
          );
        }
        return _dataSource.insertMovement(
          report.session.id,
          draft,
          userName: _sessionRepository.currentCashierName,
        );
      });

  @override
  Future<Result<List<CashMovement>>> getMovements() => guardApi(() async {
    final CashSession? session = await _current();
    return session == null
        ? const <CashMovement>[]
        : _dataSource.fetchMovements(session.id);
  });

  /// Pages of [pageSize]; the cursor is the offset of the next one.
  @override
  Future<Result<CashSessionPage>> getSessionPage({String? cursor}) =>
      guardApi(() async {
        final List<CashSession> sessions = await _dataSource.fetchSessions(
          _branchId,
        );
        final int start = int.tryParse(cursor ?? '') ?? 0;
        final int end = start + pageSize;
        return CashSessionPage(
          items: sessions.skip(start).take(pageSize).toList(),
          nextCursor: end < sessions.length ? '$end' : null,
        );
      });

  @override
  Future<Result<CashSession>> getSession(String id) =>
      guardApi(() => _dataSource.fetchSession(id));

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
