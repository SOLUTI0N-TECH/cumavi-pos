import '../../../../core/error/exceptions.dart';
import '../../../../core/utils/text_normalizer.dart';
import '../../domain/entities/cash_register.dart';
import '../../domain/entities/cash_session.dart';
import 'cash_register_data_source.dart';

/// Mock registers of the demo business, kept in memory: Sopocachi
/// (`branch-1`) has "Caja 1" and "Caja 2", Miraflores (`branch-2`) "Caja 1".
///
/// "Caja 1" of Sopocachi starts open (today at 08:30, Bs 200 float) so the
/// demo lands on the sale screen; closing it takes the app back to the
/// opening form, just like the real flow.
final class InMemoryCashRegisterDataSource implements CashRegisterDataSource {
  InMemoryCashRegisterDataSource({
    Duration? latency,
    CashSession? initialSession,
    DateTime? now,
  }) : _latency = latency ?? const Duration(milliseconds: 220) {
    _sessions.add(initialSession ?? _seedSession(now ?? DateTime.now()));
  }

  final Duration _latency;
  final List<_Register> _registers = <_Register>[
    _Register(id: 'register-1', branchId: 'branch-1', name: 'Caja 1'),
    _Register(id: 'register-2', branchId: 'branch-1', name: 'Caja 2'),
    _Register(id: 'register-3', branchId: 'branch-2', name: 'Caja 1'),
  ];
  final List<CashSession> _sessions = <CashSession>[];
  int _sequence = 1;

  @override
  Future<List<CashRegister>> fetchRegisters(String branchId) async {
    await _simulateLatency();
    return <CashRegister>[
      for (final _Register register in _registers)
        if (register.branchId == branchId) _toEntity(register),
    ];
  }

  @override
  Future<CashSession?> fetchOpenSession(String registerId) async {
    await _simulateLatency();
    return _openOf(registerId);
  }

  @override
  Future<CashSession> insertSession({
    required String registerId,
    required double openingAmount,
    required String openedByName,
  }) async {
    await _simulateLatency();
    final _Register register = _find(registerId);
    if (!register.isActive) {
      throw const DataSourceException(FailureCode.cashRegisterInactive);
    }
    if (_openOf(registerId) != null) {
      throw const DataSourceException(FailureCode.cashSessionAlreadyOpen);
    }
    final CashSession session = CashSession(
      id: 'cash-${++_sequence}',
      cashRegisterId: register.id,
      cashRegisterName: register.name,
      openedAt: DateTime.now(),
      openingAmount: openingAmount,
      openedByName: openedByName,
    );
    _sessions.add(session);
    return session;
  }

  @override
  Future<CashSession> closeSession(
    String sessionId, {
    required double countedAmount,
    required double expectedAmount,
    required String closedByName,
    String? note,
  }) async {
    await _simulateLatency();
    final int index = _sessions.indexWhere(
      (CashSession session) => session.id == sessionId,
    );
    if (index == -1) {
      throw const DataSourceException(FailureCode.cashSessionNotFound);
    }
    final CashSession current = _sessions[index];
    if (!current.isOpen) {
      throw const DataSourceException(FailureCode.cashSessionNotOpen);
    }
    final CashSession closed = current.close(
      closedAt: DateTime.now(),
      countedAmount: countedAmount,
      expectedAmount: expectedAmount,
      closedByName: closedByName,
      closingNote: note,
    );
    _sessions[index] = closed;
    return closed;
  }

  @override
  Future<CashRegister> insertRegister({
    required String branchId,
    required String name,
  }) async {
    await _simulateLatency();
    _checkName(branchId, name);
    final _Register register = _Register(
      id: 'register-${_registers.length + 1}',
      branchId: branchId,
      name: name,
    );
    _registers.add(register);
    return _toEntity(register);
  }

  @override
  Future<CashRegister> updateRegister(
    String id, {
    String? name,
    bool? isActive,
  }) async {
    await _simulateLatency();
    final _Register register = _find(id);
    if (name != null) _checkName(register.branchId, name, except: id);
    if (isActive == false && _openOf(id) != null) {
      throw const DataSourceException(FailureCode.cashSessionHasPendingWork);
    }
    register
      ..name = name ?? register.name
      ..isActive = isActive ?? register.isActive;
    return _toEntity(register);
  }

  CashSession? _openOf(String registerId) => _sessions
      .where(
        (CashSession session) =>
            session.cashRegisterId == registerId && session.isOpen,
      )
      .firstOrNull;

  _Register _find(String id) => _registers.firstWhere(
    (_Register register) => register.id == id,
    orElse: () =>
        throw const DataSourceException(FailureCode.cashRegisterNotFound),
  );

  void _checkName(String branchId, String name, {String? except}) {
    final String normalized = TextNormalizer.normalize(name);
    if (_registers.any(
      (_Register r) =>
          r.branchId == branchId &&
          r.id != except &&
          TextNormalizer.normalize(r.name) == normalized,
    )) {
      throw const DataSourceException(FailureCode.cashRegisterNameTaken);
    }
  }

  CashRegister _toEntity(_Register register) {
    final CashSession? open = _openOf(register.id);
    return CashRegister(
      id: register.id,
      branchId: register.branchId,
      name: register.name,
      isActive: register.isActive,
      openSession: open == null
          ? null
          : OpenSessionRef(
              id: open.id,
              openedAt: open.openedAt,
              openedByName: open.openedByName,
            ),
    );
  }

  Future<void> _simulateLatency() => Future<void>.delayed(_latency);

  static CashSession _seedSession(DateTime now) {
    final DateTime usualOpening = DateTime(now.year, now.month, now.day, 8, 30);
    return CashSession(
      id: 'cash-1',
      cashRegisterId: 'register-1',
      cashRegisterName: 'Caja 1',
      // Before 08:30 the demo drawer opened a moment ago: an opening in the
      // future would leave what is sold or refunded now out of the close.
      openedAt: now.isAfter(usualOpening)
          ? usualOpening
          : now.subtract(const Duration(minutes: 5)),
      openingAmount: 200,
      openedByName: 'Carla Mamani',
    );
  }
}

final class _Register {
  _Register({required this.id, required this.branchId, required this.name});

  final String id;
  final String branchId;
  String name;
  bool isActive = true;
}
