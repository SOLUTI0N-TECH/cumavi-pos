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
    String? note,
  });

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
