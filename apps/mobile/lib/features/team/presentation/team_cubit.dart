import 'package:equatable/equatable.dart';
import 'package:flutter_bloc/flutter_bloc.dart';

import '../../../core/error/failure.dart';
import '../../../core/usecases/use_case.dart';
import '../../../core/utils/result.dart';
import '../domain/team.dart';

enum TeamStatus { loading, ready, failure }

final class TeamState extends Equatable {
  const TeamState({
    this.status = TeamStatus.loading,
    this.members = const <TeamMember>[],
    this.roles = const <TeamRole>[],
    this.catalog = const <PermissionGroup>[],
    this.isBusy = false,
    this.failure,
  });

  final TeamStatus status;

  /// The owner first.
  final List<TeamMember> members;
  final List<TeamRole> roles;

  /// Every permission, for "Ver permisos" (loaded when first opened).
  final List<PermissionGroup> catalog;
  final bool isBusy;
  final Failure? failure;

  TeamMember? memberById(String id) =>
      members.where((TeamMember m) => m.id == id).firstOrNull;

  TeamRole? roleById(String id) =>
      roles.where((TeamRole r) => r.id == id).firstOrNull;

  TeamState copyWith({
    TeamStatus? status,
    List<TeamMember>? members,
    List<TeamRole>? roles,
    List<PermissionGroup>? catalog,
    bool? isBusy,
    Failure? failure,
  }) => TeamState(
    status: status ?? this.status,
    members: members ?? this.members,
    roles: roles ?? this.roles,
    catalog: catalog ?? this.catalog,
    isBusy: isBusy ?? this.isBusy,
    failure: failure,
  );

  @override
  List<Object?> get props => <Object?>[
    status,
    members,
    roles,
    catalog,
    isBusy,
    failure,
  ];
}

/// "Equipo": who works in the business, with which role and where.
class TeamCubit extends Cubit<TeamState> {
  TeamCubit({
    required GetTeam getTeam,
    required GetPermissionCatalog getPermissionCatalog,
    required AddMember addMember,
    required UpdateMember updateMember,
    required RemoveMember removeMember,
    required ResetMemberPassword resetMemberPassword,
    required SaveRole saveRole,
    required DeleteRole deleteRole,
    required ClearMemberPin clearMemberPin,
  }) : _getTeam = getTeam,
       _getPermissionCatalog = getPermissionCatalog,
       _addMember = addMember,
       _updateMember = updateMember,
       _removeMember = removeMember,
       _resetMemberPassword = resetMemberPassword,
       _saveRole = saveRole,
       _deleteRole = deleteRole,
       _clearMemberPin = clearMemberPin,
       super(const TeamState());

  final GetTeam _getTeam;
  final GetPermissionCatalog _getPermissionCatalog;
  final AddMember _addMember;
  final UpdateMember _updateMember;
  final RemoveMember _removeMember;
  final ResetMemberPassword _resetMemberPassword;
  final SaveRole _saveRole;
  final DeleteRole _deleteRole;
  final ClearMemberPin _clearMemberPin;

  Future<void> load() async {
    switch (await _getTeam(const NoParams())) {
      case Success<Team>(:final Team value):
        emit(
          state.copyWith(
            status: TeamStatus.ready,
            members: value.members,
            roles: value.roles,
            isBusy: false,
          ),
        );
      case Failed<Team>(:final failure):
        emit(
          state.copyWith(
            status: TeamStatus.failure,
            isBusy: false,
            failure: failure,
          ),
        );
    }
  }

  Future<void> loadCatalog() async {
    if (state.catalog.isNotEmpty) return;
    final List<PermissionGroup>? catalog = (await _getPermissionCatalog(
      const NoParams(),
    )).valueOrNull;
    if (catalog != null && !isClosed) emit(state.copyWith(catalog: catalog));
  }

  /// The member added, or `null` (the failure is in the state).
  Future<MemberAdded?> add(MemberDraft draft) async {
    emit(state.copyWith(isBusy: true));
    final Result<MemberAdded> result = await _addMember(draft);
    if (result case Failed<MemberAdded>(:final failure)) {
      emit(state.copyWith(isBusy: false, failure: failure));
      return null;
    }
    await load();
    return result.valueOrNull;
  }

  Future<bool> update(String id, MemberChanges changes) => _run(
    () async => switch (await _updateMember((id: id, changes: changes))) {
      Success<TeamMember>() => null,
      Failed<TeamMember>(:final failure) => failure,
    },
  );

  Future<bool> remove(String id) =>
      _run(() async => (await _removeMember(id)).failureOrNull);

  /// The new temporary password, or `null` (the failure is in the state).
  Future<String?> resetPassword(String id) async {
    emit(state.copyWith(isBusy: true));
    final Result<String> result = await _resetMemberPassword(id);
    emit(state.copyWith(isBusy: false, failure: result.failureOrNull));
    return result.valueOrNull;
  }

  /// Creates ([id] `null`) or replaces a role; the role saved, or `null`
  /// (the failure is in the state).
  Future<TeamRole?> saveRole(RoleDraft draft, {String? id}) async {
    emit(state.copyWith(isBusy: true));
    final Result<TeamRole> result = await _saveRole((id: id, draft: draft));
    if (result case Failed<TeamRole>(:final failure)) {
      emit(state.copyWith(isBusy: false, failure: failure));
      return null;
    }
    await load();
    return result.valueOrNull;
  }

  Future<bool> deleteRole(String id) =>
      _run(() async => (await _deleteRole(id)).failureOrNull);

  Future<bool> clearPin(String memberId) =>
      _run(() async => (await _clearMemberPin(memberId)).failureOrNull);

  Future<bool> _run(Future<Failure?> Function() action) async {
    emit(state.copyWith(isBusy: true));
    final Failure? failure = await action();
    if (failure != null) {
      emit(state.copyWith(isBusy: false, failure: failure));
      return false;
    }
    await load();
    return true;
  }
}
