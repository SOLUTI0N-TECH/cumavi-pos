import 'package:equatable/equatable.dart';

import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../../auth/domain/entities/membership.dart';
import '../../auth/domain/usecases/account_usecases.dart';

enum MemberStatus { active, suspended }

/// A role of the business; the backend only has its four system roles.
final class TeamRole extends Equatable {
  const TeamRole({
    required this.id,
    required this.name,
    required this.permissions,
    this.description = '',
    this.templateKey,
    this.memberCount = 0,
  });

  final String id;

  /// "Cajero / Vendedor"
  final String name;
  final String description;

  /// `admin`, `branch_manager`, `cashier` or `stock`.
  final String? templateKey;
  final Set<String> permissions;
  final int memberCount;

  @override
  List<Object?> get props => <Object?>[
    id,
    name,
    description,
    templateKey,
    permissions,
    memberCount,
  ];
}

/// A person of the team: their role and the branches they work in.
final class TeamMember extends Equatable {
  const TeamMember({
    required this.id,
    required this.displayName,
    required this.email,
    required this.roleId,
    required this.roleName,
    required this.joinedAt,
    this.phone,
    this.isOwner = false,
    this.status = MemberStatus.active,
    this.allBranches = false,
    this.branches = const <BranchRef>[],
    this.lastLoginAt,
  });

  final String id;
  final String displayName;
  final String email;

  /// National number (`71234567`).
  final String? phone;
  final bool isOwner;
  final MemberStatus status;
  final String roleId;
  final String roleName;
  final bool allBranches;
  final List<BranchRef> branches;
  final DateTime joinedAt;
  final DateTime? lastLoginAt;

  bool get isSuspended => status == MemberStatus.suspended;

  /// "CM" for Carla Mamani.
  String get initials => displayName
      .trim()
      .split(RegExp(r'\s+'))
      .where((String part) => part.isNotEmpty)
      .take(2)
      .map((String part) => part[0].toUpperCase())
      .join();

  @override
  List<Object?> get props => <Object?>[
    id,
    displayName,
    email,
    phone,
    isOwner,
    status,
    roleId,
    roleName,
    allBranches,
    branches,
    joinedAt,
    lastLoginAt,
  ];
}

/// One permission of the catalog, for "Ver permisos".
final class PermissionInfo extends Equatable {
  const PermissionInfo({
    required this.key,
    required this.description,
    this.sensitive = false,
  });

  final String key;
  final String description;

  /// Audited (cancelling sales, adjusting stock…).
  final bool sensitive;

  @override
  List<Object?> get props => <Object?>[key, description, sensitive];
}

/// The permissions of one area ("Ventas", "Caja"…).
final class PermissionGroup extends Equatable {
  const PermissionGroup({required this.module, required this.permissions});

  /// `sales`, `cash`…
  final String module;
  final List<PermissionInfo> permissions;

  @override
  List<Object?> get props => <Object?>[module, permissions];
}

/// A person to add to the team, with the password they start with.
final class MemberDraft extends Equatable {
  const MemberDraft({
    required this.displayName,
    required this.email,
    required this.password,
    required this.roleId,
    this.phone,
    this.allBranches = false,
    this.branchIds = const <String>[],
  });

  final String displayName;
  final String email;
  final String password;
  final String? phone;
  final String roleId;
  final bool allBranches;
  final List<String> branchIds;

  @override
  List<Object?> get props => <Object?>[
    displayName,
    email,
    password,
    phone,
    roleId,
    allBranches,
    branchIds,
  ];
}

/// What changes of a member; `null` fields stay.
final class MemberChanges extends Equatable {
  const MemberChanges({
    this.roleId,
    this.allBranches,
    this.branchIds,
    this.status,
  });

  final String? roleId;
  final bool? allBranches;
  final List<String>? branchIds;
  final MemberStatus? status;

  @override
  List<Object?> get props => <Object?>[roleId, allBranches, branchIds, status];
}

/// A member just added. [hadAccount] when the email already had a Cumavi
/// account: it keeps its own password and the one typed is not used.
final class MemberAdded extends Equatable {
  const MemberAdded({required this.member, required this.hadAccount});

  final TeamMember member;
  final bool hadAccount;

  @override
  List<Object?> get props => <Object?>[member, hadAccount];
}

/// The team of the active business: in memory for the demo, the backend's
/// `/v1/members` otherwise.
abstract interface class TeamRepository {
  /// The owner first, then by when they joined.
  Future<Result<List<TeamMember>>> getMembers();

  Future<Result<List<TeamRole>>> getRoles();

  Future<Result<List<PermissionGroup>>> getPermissionCatalog();

  Future<Result<MemberAdded>> addMember(MemberDraft draft);

  /// `lastOwnerCannotLeave` on the owner.
  Future<Result<TeamMember>> updateMember(String id, MemberChanges changes);

  Future<Result<void>> removeMember(String id);

  /// A new temporary password, shown once; their sessions are closed.
  Future<Result<String>> resetPassword(String id);
}

final RegExp _email = RegExp(r'^[^@\s]+@[^@\s]+\.[^@\s]+$');

/// The members and the roles to pick from, together.
typedef Team = ({List<TeamMember> members, List<TeamRole> roles});

final class GetTeam implements UseCase<Team, NoParams> {
  const GetTeam(this._repository);

  final TeamRepository _repository;

  @override
  Future<Result<Team>> call(NoParams input) async {
    final Result<List<TeamMember>> members = await _repository.getMembers();
    if (members case Failed<List<TeamMember>>(:final Failure failure)) {
      return Failed<Team>(failure);
    }
    final Result<List<TeamRole>> roles = await _repository.getRoles();
    if (roles case Failed<List<TeamRole>>(:final Failure failure)) {
      return Failed<Team>(failure);
    }
    return Success<Team>((
      members: members.valueOrNull!,
      roles: roles.valueOrNull!,
    ));
  }
}

final class GetPermissionCatalog
    implements UseCase<List<PermissionGroup>, NoParams> {
  const GetPermissionCatalog(this._repository);

  final TeamRepository _repository;

  @override
  Future<Result<List<PermissionGroup>>> call(NoParams input) =>
      _repository.getPermissionCatalog();
}

/// "Agregar miembro": name and surname, an email, a password like the
/// backend's and, unless they work everywhere, at least one branch.
final class AddMember implements UseCase<MemberAdded, MemberDraft> {
  const AddMember(this._repository);

  final TeamRepository _repository;

  @override
  Future<Result<MemberAdded>> call(MemberDraft input) async {
    final String name = input.displayName.trim().replaceAll(
      RegExp(r'\s+'),
      ' ',
    );
    if (name.length < 2 || !name.contains(' ')) {
      return const Failed<MemberAdded>(
        ValidationFailure(FailureCode.fullNameRequired),
      );
    }
    final String email = input.email.trim().toLowerCase();
    if (!_email.hasMatch(email)) {
      return const Failed<MemberAdded>(
        ValidationFailure(FailureCode.invalidEmail),
      );
    }
    if (PasswordRules.check(input.password) case final Failure failure) {
      return Failed<MemberAdded>(failure);
    }
    final String phone = input.phone?.trim() ?? '';
    if (phone.isNotEmpty && !BolivianPhoneNumber.isValidMobile(phone)) {
      return const Failed<MemberAdded>(
        ValidationFailure(FailureCode.invalidMobileNumber),
      );
    }
    if (!input.allBranches && input.branchIds.isEmpty) {
      return const Failed<MemberAdded>(
        ValidationFailure(FailureCode.branchRequired),
      );
    }
    return _repository.addMember(
      MemberDraft(
        displayName: name,
        email: email,
        password: input.password,
        phone: phone.isEmpty ? null : BolivianPhoneNumber.normalize(phone),
        roleId: input.roleId,
        allBranches: input.allBranches,
        branchIds: input.allBranches ? const <String>[] : input.branchIds,
      ),
    );
  }
}

typedef MemberUpdate = ({String id, MemberChanges changes});

/// Role, branches or access (suspend, reactivate) of a member.
final class UpdateMember implements UseCase<TeamMember, MemberUpdate> {
  const UpdateMember(this._repository);

  final TeamRepository _repository;

  @override
  Future<Result<TeamMember>> call(MemberUpdate input) async {
    final MemberChanges changes = input.changes;
    if (changes.allBranches == false &&
        (changes.branchIds ?? const []).isEmpty) {
      return const Failed<TeamMember>(
        ValidationFailure(FailureCode.branchRequired),
      );
    }
    return _repository.updateMember(input.id, changes);
  }
}

final class RemoveMember implements UseCase<void, String> {
  const RemoveMember(this._repository);

  final TeamRepository _repository;

  @override
  Future<Result<void>> call(String input) => _repository.removeMember(input);
}

final class ResetMemberPassword implements UseCase<String, String> {
  const ResetMemberPassword(this._repository);

  final TeamRepository _repository;

  @override
  Future<Result<String>> call(String input) => _repository.resetPassword(input);
}
