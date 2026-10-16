import '../../../../core/utils/result.dart';
import '../entities/cash_close_summary.dart';
import '../entities/cash_movement.dart';
import '../entities/cash_register.dart';
import '../entities/cash_session.dart';

/// Input for closing the drawer.
final class CloseCashSessionInput {
  const CloseCashSessionInput({required this.countedAmount, this.note});

  final double countedAmount;
  final String? note;
}

/// The cash registers of the active branch and the session of the one this
/// device works with (its choice is kept on the device).
abstract interface class CashRegisterRepository {
  /// Registers of the active branch, with who has each one open.
  Future<Result<List<CashRegister>>> getRegisters();

  /// The register this device works with; `null` until one is chosen.
  String? get selectedRegisterId;

  void selectRegister(String? registerId);

  /// The open session of the chosen register, or `null` (none chosen, or
  /// it is closed).
  Future<Result<CashSession?>> getCurrentSession();

  Future<Result<bool>> hasOpenSession();

  /// Opens the chosen register (`cashSessionAlreadyOpen` if someone did).
  Future<Result<CashSession>> openSession({required double openingAmount});

  /// The close report of the open session; blind without
  /// `cash.view_expected`.
  Future<Result<CashCloseSummary>> getCloseSummary();

  Future<Result<CashSession>> closeSession(CloseCashSessionInput input);

  /// Puts money in or takes it out of the open session's drawer
  /// (`insufficientCash` when more goes out than it holds).
  Future<Result<CashMovement>> recordMovement(CashMovementDraft draft);

  /// Movements of the open session, oldest first.
  Future<Result<List<CashMovement>>> getMovements();

  /// The branch's sessions, newest first (`cash.view_all_sessions`).
  Future<Result<CashSessionPage>> getSessionPage({String? cursor});

  Future<Result<CashSession>> getSession(String id);

  Future<Result<CashRegister>> createRegister(String name);

  /// `cashSessionHasPendingWork` when deactivating an open one.
  Future<Result<CashRegister>> updateRegister(
    String id, {
    String? name,
    bool? isActive,
  });
}
