import '../../domain/entities/cash_movement.dart';
import '../../domain/entities/cash_register.dart';
import '../../domain/entities/cash_session.dart';

/// Storage contract of the demo's registers and sessions.
abstract interface class CashRegisterDataSource {
  /// Registers of [branchId], with who has each one open.
  Future<List<CashRegister>> fetchRegisters(String branchId);

  Future<CashSession?> fetchOpenSession(String registerId);

  Future<CashSession> insertSession({
    required String registerId,
    required double openingAmount,
    required String openedByName,
  });

  Future<CashSession> closeSession(
    String sessionId, {
    required double countedAmount,
    required double expectedAmount,
    required String closedByName,
    required CashSnapshot snapshot,
    String? note,
  });

  Future<CashMovement> insertMovement(
    String sessionId,
    CashMovementDraft draft, {
    required String userName,
  });

  /// Oldest first.
  Future<List<CashMovement>> fetchMovements(String sessionId);

  /// Sessions of [branchId], newest first.
  Future<List<CashSession>> fetchSessions(String branchId);

  Future<CashSession> fetchSession(String id);

  Future<CashRegister> insertRegister({
    required String branchId,
    required String name,
  });

  Future<CashRegister> updateRegister(
    String id, {
    String? name,
    bool? isActive,
  });
}
