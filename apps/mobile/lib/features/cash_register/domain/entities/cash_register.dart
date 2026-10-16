import 'package:equatable/equatable.dart';

/// Who has a register open and since when.
final class OpenSessionRef extends Equatable {
  const OpenSessionRef({
    required this.id,
    required this.openedAt,
    required this.openedByName,
  });

  final String id;
  final DateTime openedAt;
  final String openedByName;

  @override
  List<Object?> get props => <Object?>[id, openedAt, openedByName];
}

/// A cash drawer of a branch ("Caja 1"). A branch may have several, each
/// with at most one open session.
final class CashRegister extends Equatable {
  const CashRegister({
    required this.id,
    required this.branchId,
    required this.name,
    this.isActive = true,
    this.openSession,
  });

  final String id;
  final String branchId;
  final String name;
  final bool isActive;

  /// `null` while it is closed.
  final OpenSessionRef? openSession;

  bool get isOpen => openSession != null;

  @override
  List<Object?> get props => <Object?>[
    id,
    branchId,
    name,
    isActive,
    openSession,
  ];
}
