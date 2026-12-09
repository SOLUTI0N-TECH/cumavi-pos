import 'dart:math';

import '../../../core/domain/bolivian_phone_number.dart';
import '../../../core/error/exceptions.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/json.dart';
import '../../../core/utils/result.dart';
import '../../auth/domain/entities/membership.dart';
import '../../auth/domain/repositories/session_repository.dart';
import '../domain/team.dart';
import 'team_seed_data.dart';

/// A random password of [length] letters and digits (no look-alikes).
String generatePassword({int length = 10, Random? random}) {
  const String letters = 'abcdefghjkmnpqrstuvwxyzABCDEFGHJKMNPQRSTUVWXYZ';
  const String digits = '23456789';
  final Random rng = random ?? Random.secure();
  final List<String> chars = <String>[
    letters[rng.nextInt(letters.length)],
    digits[rng.nextInt(digits.length)],
    for (int i = 2; i < length; i++)
      (letters + digits)[rng.nextInt(letters.length + digits.length)],
  ]..shuffle(rng);
  return chars.join();
}

/// The demo team, kept in memory with the backend's rules: the owner is
/// never edited or removed and an email is in the team only once.
final class InMemoryTeamRepository implements TeamRepository {
  InMemoryTeamRepository({
    required SessionRepository session,
    Duration? latency,
  }) : _session = session,
       _latency = latency ?? const Duration(milliseconds: 220) {
    final List<BranchRef> branches = _branches;
    final DateTime now = DateTime.now();
    _members.addAll(<TeamMember>[
      TeamMember(
        id: 'member-owner',
        hasPin: true,
        displayName: 'Carla Mamani',
        email: 'carla@illimani.bo',
        phone: '76543210',
        isOwner: true,
        roleId: 'role-admin',
        roleName: 'Administrador',
        allBranches: true,
        branches: branches,
        joinedAt: now.subtract(const Duration(days: 120)),
        lastLoginAt: now,
      ),
      TeamMember(
        id: 'member-manager',
        hasPin: true,
        displayName: 'Jorge Quispe',
        email: 'jorge@illimani.bo',
        roleId: 'role-branch-manager',
        roleName: 'Encargado de sucursal',
        branches: branches,
        joinedAt: now.subtract(const Duration(days: 60)),
        lastLoginAt: now.subtract(const Duration(days: 1)),
      ),
      TeamMember(
        id: 'member-cashier',
        hasPin: true,
        displayName: 'Lucía Condori',
        email: 'lucia@illimani.bo',
        phone: '71234567',
        roleId: 'role-cashier',
        roleName: 'Cajero / Vendedor',
        branches: branches.take(1).toList(),
        joinedAt: now.subtract(const Duration(days: 20)),
        lastLoginAt: now.subtract(const Duration(hours: 5)),
      ),
    ]);
  }

  final SessionRepository _session;
  final Duration _latency;
  final List<TeamMember> _members = <TeamMember>[];
  final List<TeamRole> _roles = List<TeamRole>.of(TeamSeedData.roles);
  int _sequence = 0;

  List<BranchRef> get _branches =>
      _session.activeMembership?.branches ?? const <BranchRef>[];

  @override
  Future<Result<List<TeamMember>>> getMembers() async {
    await Future<void>.delayed(_latency);
    return Success<List<TeamMember>>(List<TeamMember>.of(_members));
  }

  @override
  Future<Result<List<TeamRole>>> getRoles() async {
    await Future<void>.delayed(_latency);
    return Success<List<TeamRole>>(<TeamRole>[
      for (final TeamRole role in _roles)
        TeamRole(
          id: role.id,
          name: role.name,
          description: role.description,
          templateKey: role.templateKey,
          isSystem: role.isSystem,
          permissions: role.permissions,
          memberCount: _membersWith(role.id),
        ),
    ]);
  }

  @override
  Future<Result<List<PermissionGroup>>> getPermissionCatalog() async =>
      const Success<List<PermissionGroup>>(TeamSeedData.catalog);

  @override
  Future<Result<MemberAdded>> addMember(MemberDraft draft) => guardApi(
    () async {
      await Future<void>.delayed(_latency);
      if (_members.any((TeamMember m) => m.email == draft.email)) {
        throw const DataSourceException(FailureCode.businessAlreadyRegistered);
      }
      final TeamRole role = _role(draft.roleId);
      final TeamMember member = TeamMember(
        id: 'member-${++_sequence}-${DateTime.now().microsecondsSinceEpoch}',
        displayName: draft.displayName,
        email: draft.email,
        phone: draft.phone,
        roleId: role.id,
        roleName: role.name,
        allBranches: draft.allBranches,
        branches: _branchesOf(draft.allBranches, draft.branchIds),
        joinedAt: DateTime.now(),
      );
      _members.add(member);
      return MemberAdded(member: member, hadAccount: false);
    },
  );

  @override
  Future<Result<TeamMember>> updateMember(String id, MemberChanges changes) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final TeamMember current = _find(id);
        final TeamRole role = _role(changes.roleId ?? current.roleId);
        final bool allBranches = changes.allBranches ?? current.allBranches;
        final TeamMember updated = TeamMember(
          id: current.id,
          displayName: current.displayName,
          email: current.email,
          phone: current.phone,
          roleId: role.id,
          roleName: role.name,
          status: changes.status ?? current.status,
          allBranches: allBranches,
          branches: changes.branchIds == null && changes.allBranches == null
              ? current.branches
              : _branchesOf(allBranches, changes.branchIds ?? const <String>[]),
          joinedAt: current.joinedAt,
          lastLoginAt: current.lastLoginAt,
          hasPin: current.hasPin,
        );
        _members[_members.indexOf(current)] = updated;
        return updated;
      });

  @override
  Future<Result<void>> removeMember(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    _members.remove(_find(id));
  });

  @override
  Future<Result<String>> resetPassword(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    _find(id);
    return generatePassword();
  });

  @override
  Future<Result<TeamRole>> createRole(RoleDraft draft) => guardApi(() async {
    await Future<void>.delayed(_latency);
    _assertNameFree(draft.name);
    final TeamRole role = TeamRole(
      id: 'role-${++_sequence}-${DateTime.now().microsecondsSinceEpoch}',
      name: draft.name,
      description: draft.description,
      permissions: Set<String>.of(draft.permissions),
    );
    _roles.add(role);
    return role;
  });

  @override
  Future<Result<TeamRole>> updateRole(String id, RoleDraft draft) =>
      guardApi(() async {
        await Future<void>.delayed(_latency);
        final TeamRole current = _role(id);
        _assertNameFree(draft.name, except: id);
        final TeamRole updated = TeamRole(
          id: id,
          name: draft.name,
          description: draft.description,
          templateKey: current.templateKey,
          isSystem: current.isSystem,
          permissions: Set<String>.of(draft.permissions),
          memberCount: _membersWith(id),
        );
        _roles[_roles.indexOf(current)] = updated;
        for (int i = 0; i < _members.length; i++) {
          final TeamMember member = _members[i];
          if (member.roleId == id && member.roleName != draft.name) {
            _members[i] = _withRoleName(member, draft.name);
          }
        }
        return updated;
      });

  @override
  Future<Result<void>> deleteRole(String id) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final TeamRole role = _role(id);
    if (role.isSystem) {
      throw const DataSourceException(FailureCode.systemRoleCannotBeDeleted);
    }
    if (_membersWith(id) > 0) {
      throw const DataSourceException(FailureCode.roleInUse);
    }
    _roles.remove(role);
  });

  @override
  Future<Result<void>> clearPin(String memberId) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final TeamMember member = _members.firstWhere(
      (TeamMember m) => m.id == memberId,
      orElse: () => throw const DataSourceException(FailureCode.memberNotFound),
    );
    _members[_members.indexOf(member)] = _copy(member, hasPin: false);
  });

  int _membersWith(String roleId) =>
      _members.where((TeamMember m) => m.roleId == roleId).length;

  void _assertNameFree(String name, {String? except}) {
    final String wanted = name.trim().toLowerCase();
    if (_roles.any(
      (TeamRole r) => r.id != except && r.name.trim().toLowerCase() == wanted,
    )) {
      throw const DataSourceException(FailureCode.roleNameTaken);
    }
  }

  TeamMember _withRoleName(TeamMember member, String roleName) =>
      _copy(member, roleName: roleName);

  TeamMember _copy(TeamMember member, {String? roleName, bool? hasPin}) =>
      TeamMember(
        id: member.id,
        displayName: member.displayName,
        email: member.email,
        phone: member.phone,
        isOwner: member.isOwner,
        status: member.status,
        roleId: member.roleId,
        roleName: roleName ?? member.roleName,
        allBranches: member.allBranches,
        branches: member.branches,
        joinedAt: member.joinedAt,
        lastLoginAt: member.lastLoginAt,
        hasPin: hasPin ?? member.hasPin,
      );

  /// Anyone but the owner, who cannot be changed from here.
  TeamMember _find(String id) {
    final TeamMember member = _members.firstWhere(
      (TeamMember m) => m.id == id,
      orElse: () => throw const DataSourceException(FailureCode.memberNotFound),
    );
    if (member.isOwner) {
      throw const DataSourceException(FailureCode.lastOwnerCannotLeave);
    }
    return member;
  }

  TeamRole _role(String id) => _roles.firstWhere(
    (TeamRole role) => role.id == id,
    orElse: () => throw const DataSourceException(FailureCode.roleNotFound),
  );

  List<BranchRef> _branchesOf(bool all, List<String> ids) => <BranchRef>[
    for (final BranchRef branch in _branches)
      if (all || ids.contains(branch.id)) branch,
  ];
}

/// [TeamRepository] against `/v1/members`, `/v1/roles` and
/// `/v1/permissions` (business-wide, no branch).
final class RemoteTeamRepository implements TeamRepository {
  RemoteTeamRepository({required ApiClient client}) : _client = client;

  final ApiClient _client;

  @override
  Future<Result<List<TeamMember>>> getMembers() => guardApi(() async {
    final Object? data = await _client.get('/members');
    return <TeamMember>[for (final Json item in jsonList(data)) member(item)];
  });

  @override
  Future<Result<List<TeamRole>>> getRoles() => guardApi(() async {
    final Object? data = await _client.get('/roles');
    return <TeamRole>[for (final Json item in jsonList(data)) role(item)];
  });

  @override
  Future<Result<List<PermissionGroup>>> getPermissionCatalog() =>
      guardApi(() async {
        final Object? data = await _client.get('/permissions');
        return <PermissionGroup>[
          for (final Json group in jsonList(data))
            PermissionGroup(
              module: group.str('module'),
              permissions: <PermissionInfo>[
                for (final Json permission in group.list('permissions'))
                  PermissionInfo(
                    key: permission.str('key'),
                    description: permission.str('description'),
                    sensitive: permission.flag('sensitive'),
                  ),
              ],
            ),
        ];
      });

  @override
  Future<Result<MemberAdded>> addMember(MemberDraft draft) => guardApi(
    () async {
      final Json data = await _client.post(
        '/members',
        body: <String, Object?>{
          'displayName': draft.displayName,
          'email': draft.email,
          'password': draft.password,
          if (draft.phone case final String phone)
            'phone': BolivianPhoneNumber.normalize(phone),
          'roleId': draft.roleId,
          'allBranches': draft.allBranches,
          if (!draft.allBranches) 'branchIds': draft.branchIds,
        },
      ) as Json;
      // An existing account keeps its password and its name; the server
      // answers `temporaryPassword: null` either way when one is sent, so
      // tell it by the account having signed in or by the name it kept.
      final TeamMember added = member(data.obj('member'));
      return MemberAdded(
        member: added,
        hadAccount:
            added.lastLoginAt != null || added.displayName != draft.displayName,
      );
    },
  );

  @override
  Future<Result<TeamMember>> updateMember(String id, MemberChanges changes) =>
      guardApi(() async {
        final Json data = await _client.patch(
          '/members/$id',
          body: <String, Object?>{
            'roleId': ?changes.roleId,
            'allBranches': ?changes.allBranches,
            'branchIds': ?changes.branchIds,
            'status': ?changes.status?.name,
          },
        ) as Json;
        return member(data);
      });

  @override
  Future<Result<void>> removeMember(String id) =>
      guardApi(() => _client.delete('/members/$id'));

  @override
  Future<Result<String>> resetPassword(String id) => guardApi(() async {
    final Json data = await _client.post('/members/$id/reset-password') as Json;
    return data.str('temporaryPassword');
  });

  @override
  Future<Result<TeamRole>> createRole(RoleDraft draft) => guardApi(() async {
    final String id = ApiClient.newId();
    final Json data = await _client.post(
      '/roles',
      idempotencyKey: id,
      body: <String, Object?>{'id': id, ..._roleBody(draft)},
    ) as Json;
    return role(data);
  });

  @override
  Future<Result<TeamRole>> updateRole(String id, RoleDraft draft) =>
      guardApi(() async {
        final Json data =
            await _client.patch('/roles/$id', body: _roleBody(draft)) as Json;
        return role(data);
      });

  @override
  Future<Result<void>> deleteRole(String id) =>
      guardApi(() => _client.delete('/roles/$id'));

  @override
  Future<Result<void>> clearPin(String memberId) =>
      guardApi(() => _client.delete('/members/$memberId/pin'));

  static Map<String, Object?> _roleBody(RoleDraft draft) => <String, Object?>{
    'name': draft.name,
    'description': draft.description.isEmpty ? null : draft.description,
    'permissionKeys': (draft.permissions.toList()..sort()),
  };

  /// `RoleDto` → [TeamRole].
  static TeamRole role(Json json) => TeamRole(
    id: json.str('id'),
    name: json.str('name'),
    description: json.strOrNull('description') ?? '',
    templateKey: json.strOrNull('templateKey'),
    isSystem: json.flag('isSystem'),
    permissions: json.strings('permissions').toSet(),
    memberCount: json.integerOrNull('memberCount') ?? 0,
  );

  /// `MemberDto` → [TeamMember]; the phone comes as E.164.
  static TeamMember member(Json json) {
    final Json role = json.obj('role');
    final String? phone = json.strOrNull('phone');
    return TeamMember(
      id: json.str('id'),
      displayName: json.str('displayName'),
      email: json.strOrNull('email') ?? '',
      phone: phone == null ? null : BolivianPhoneNumber.normalize(phone),
      isOwner: json.flag('isOwner'),
      status: json.strOrNull('status') == 'suspended'
          ? MemberStatus.suspended
          : MemberStatus.active,
      roleId: role.str('id'),
      roleName: role.str('name'),
      allBranches: json.flag('allBranches'),
      branches: <BranchRef>[
        for (final Json branch in json.list('branches'))
          BranchRef(
            id: branch.str('id'),
            name: branch.str('name'),
            code: branch.strOrNull('code') ?? '',
          ),
      ],
      joinedAt: json.date('joinedAt'),
      lastLoginAt: json.dateOrNull('lastLoginAt'),
      hasPin: json.flag('hasPin'),
    );
  }
}
