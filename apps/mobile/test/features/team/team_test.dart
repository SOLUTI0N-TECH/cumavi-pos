import 'package:cumavi_pos_mobile/core/error/failure.dart';
import 'package:cumavi_pos_mobile/core/usecases/use_case.dart';
import 'package:cumavi_pos_mobile/core/utils/result.dart';
import 'package:cumavi_pos_mobile/features/auth/data/datasources/in_memory_session_store.dart';
import 'package:cumavi_pos_mobile/features/team/data/team_repositories.dart';
import 'package:cumavi_pos_mobile/features/team/domain/team.dart';
import 'package:dio/dio.dart';
import 'package:flutter_test/flutter_test.dart';

import '../../helpers/fake_api.dart';

Map<String, Object?> memberDto({
  String id = 'm2',
  String displayName = 'Lucía Condori',
  String? lastLoginAt,
  String status = 'active',
}) => <String, Object?>{
  'id': id,
  'userId': 'u2',
  'displayName': displayName,
  'email': 'lucia@illimani.bo',
  'phone': '+59171234567',
  'isOwner': false,
  'status': status,
  'role': <String, Object?>{
    'id': 'r-cashier',
    'name': 'Cajero / Vendedor',
    'templateKey': 'cashier',
  },
  'allBranches': false,
  'branches': <Object?>[
    <String, Object?>{'id': 'c2', 'name': 'Miraflores', 'code': 'C2'},
  ],
  'joinedAt': '2026-10-01T14:00:00.000Z',
  'lastLoginAt': lastLoginAt,
};

Map<String, Object?> roleDto({
  String id = 'r-night',
  String name = 'Turno noche',
  List<String> permissions = const <String>['sale.create'],
}) => <String, Object?>{
  'id': id,
  'name': name,
  'description': null,
  'templateKey': null,
  'isSystem': false,
  'permissions': permissions,
  'memberCount': 0,
};

const MemberDraft lucia = MemberDraft(
  displayName: 'Lucía Condori',
  email: 'lucia@illimani.bo',
  password: 'caja2026x',
  roleId: 'r-cashier',
  branchIds: <String>['c2'],
);

final class _Recorder extends Fake implements TeamRepository {
  MemberDraft? draft;
  final List<String> roleCalls = <String>[];

  @override
  Future<Result<TeamRole>> createRole(RoleDraft draft) async {
    roleCalls.add('create ${draft.name}|${draft.description}');
    return Success<TeamRole>(
      TeamRole(id: 'r', name: draft.name, permissions: draft.permissions),
    );
  }

  @override
  Future<Result<TeamRole>> updateRole(String id, RoleDraft draft) async {
    roleCalls.add('update $id ${draft.name}|${draft.description}');
    return Success<TeamRole>(
      TeamRole(id: id, name: draft.name, permissions: draft.permissions),
    );
  }

  @override
  Future<Result<MemberAdded>> addMember(MemberDraft draft) async {
    this.draft = draft;
    return Success<MemberAdded>(
      MemberAdded(
        member: RemoteTeamRepository.member(memberDto()),
        hadAccount: false,
      ),
    );
  }
}

void main() {
  group('against the API', () {
    test('reads the members and the roles', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => request.uri.path == '/v1/roles'
            ? ok(<Object?>[
                <String, Object?>{
                  'id': 'r-cashier',
                  'name': 'Cajero / Vendedor',
                  'description': 'Vende y cobra',
                  'templateKey': 'cashier',
                  'isSystem': true,
                  'permissions': <String>['sale.create', 'cash.open'],
                  'memberCount': 2,
                },
              ])
            : ok(<Object?>[memberDto(lastLoginAt: '2026-10-15T12:00:00Z')]),
      );
      final RemoteTeamRepository repository = RemoteTeamRepository(
        client: await fakeClient(adapter),
      );

      final TeamMember member =
          (await repository.getMembers()).valueOrNull!.single;
      final TeamRole role = (await repository.getRoles()).valueOrNull!.single;

      expect(member.phone, '71234567');
      expect(member.roleName, 'Cajero / Vendedor');
      expect(member.branches.single.code, 'C2');
      expect(member.lastLoginAt, isNotNull);
      expect(role.permissions, <String>{'sale.create', 'cash.open'});
      expect(role.isSystem, isTrue);
      expect(role.memberCount, 2);
      expect(adapter.requests.first.uri.path, '/v1/members');
    });

    test('adds a member with the password the owner chose', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'member': memberDto(),
          'temporaryPassword': null,
        }, status: 201),
      );
      final RemoteTeamRepository repository = RemoteTeamRepository(
        client: await fakeClient(adapter),
      );

      final MemberAdded added = (await repository.addMember(lucia))
          .valueOrNull!;

      expect(added.hadAccount, isFalse);
      expect(adapter.requests.single.method, 'POST');
      expect(adapter.requests.single.data, <String, Object?>{
        'displayName': 'Lucía Condori',
        'email': 'lucia@illimani.bo',
        'password': 'caja2026x',
        'roleId': 'r-cashier',
        'allBranches': false,
        'branchIds': <String>['c2'],
      });
    });

    test('an email with an account keeps its own password', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => ok(<String, Object?>{
          'member': memberDto(displayName: 'Lucy Condori'),
          'temporaryPassword': null,
        }, status: 201),
      );
      final RemoteTeamRepository repository = RemoteTeamRepository(
        client: await fakeClient(adapter),
      );

      expect((await repository.addMember(lucia)).valueOrNull!.hadAccount, true);
    });

    test('suspends, changes branches, removes and resets', () async {
      final FakeAdapter adapter = FakeAdapter((RequestOptions request) {
        if (request.method == 'DELETE') return ResponseBody.fromString('', 204);
        if (request.uri.path.endsWith('/reset-password')) {
          return ok(<String, Object?>{'temporaryPassword': 'Tmp4wxyz'});
        }
        return ok(memberDto(status: 'suspended'));
      });
      final RemoteTeamRepository repository = RemoteTeamRepository(
        client: await fakeClient(adapter),
      );

      final TeamMember suspended = (await repository.updateMember(
        'm2',
        const MemberChanges(status: MemberStatus.suspended),
      )).valueOrNull!;
      await repository.updateMember(
        'm2',
        const MemberChanges(allBranches: false, branchIds: <String>['c1']),
      );
      final Result<void> removed = await repository.removeMember('m2');
      final String password = (await repository.resetPassword('m2'))
          .valueOrNull!;

      expect(suspended.isSuspended, isTrue);
      expect(removed, isA<Success<void>>());
      expect(password, 'Tmp4wxyz');
      expect(
        adapter.requests.map((RequestOptions r) => '${r.method} ${r.uri.path}'),
        <String>[
          'PATCH /v1/members/m2',
          'PATCH /v1/members/m2',
          'DELETE /v1/members/m2',
          'POST /v1/members/m2/reset-password',
        ],
      );
      expect(adapter.requests[0].data, <String, Object?>{
        'status': 'suspended',
      });
      expect(adapter.requests[1].data, <String, Object?>{
        'allBranches': false,
        'branchIds': <String>['c1'],
      });
    });

    test('creates, edits and deletes roles', () async {
      final FakeAdapter adapter = FakeAdapter((RequestOptions request) {
        if (request.method == 'DELETE') return ResponseBody.fromString('', 204);
        return ok(
          roleDto(permissions: <String>['sale.create', 'sale.discount']),
          status: request.method == 'POST' ? 201 : 200,
        );
      });
      final RemoteTeamRepository repository = RemoteTeamRepository(
        client: await fakeClient(adapter),
      );

      final TeamRole created = (await repository.createRole(
        const RoleDraft(
          name: 'Turno noche',
          permissions: <String>{'sale.discount', 'sale.create'},
        ),
      )).valueOrNull!;
      await repository.updateRole(
        'r-night',
        const RoleDraft(
          name: 'Noche',
          description: 'Cierra la tienda',
          permissions: <String>{'sale.create'},
        ),
      );
      final Result<void> deleted = await repository.deleteRole('r-night');

      expect(created.isSystem, isFalse);
      expect(created.permissions, <String>{'sale.create', 'sale.discount'});
      expect(deleted, isA<Success<void>>());
      final RequestOptions post = adapter.requests[0];
      expect(post.method, 'POST');
      expect(post.uri.path, '/v1/roles');
      final Map<String, Object?> body = post.data as Map<String, Object?>;
      expect(body['id'], post.headers['Idempotency-Key']);
      expect(body['permissionKeys'], <String>['sale.create', 'sale.discount']);
      expect(body['description'], isNull);
      expect(adapter.requests[1].data, <String, Object?>{
        'name': 'Noche',
        'description': 'Cierra la tienda',
        'permissionKeys': <String>['sale.create'],
      });
      expect(
        '${adapter.requests[2].method} ${adapter.requests[2].uri.path}',
        'DELETE /v1/roles/r-night',
      );
    });

    test('a role with members is a conflict', () async {
      final FakeAdapter adapter = FakeAdapter(
        (RequestOptions request) => json(409, <String, Object?>{
          'ok': false,
          'statusCode': 409,
          'code': 'roleInUse',
          'message': 'Reassign its members first',
          'details': <String, Object?>{'memberCount': 2},
        }),
      );
      final RemoteTeamRepository repository = RemoteTeamRepository(
        client: await fakeClient(adapter),
      );

      final Failure? failure = (await repository.deleteRole('r-night'))
          .failureOrNull;

      expect(failure, isA<ConflictFailure>());
      expect(failure?.code, FailureCode.roleInUse);
    });
  });

  group('adding a member', () {
    Future<Failure?> failureOf(MemberDraft draft) async =>
        (await AddMember(_Recorder())(draft)).failureOrNull;

    test(
      'asks for name and surname, a valid email and a strong password',
      () async {
        expect(
          (await failureOf(
            const MemberDraft(
              displayName: 'Lucía',
              email: 'lucia@illimani.bo',
              password: 'caja2026x',
              roleId: 'r',
              allBranches: true,
            ),
          ))?.code,
          FailureCode.fullNameRequired,
        );
        expect(
          (await failureOf(
            const MemberDraft(
              displayName: 'Lucía Condori',
              email: 'lucia@',
              password: 'caja2026x',
              roleId: 'r',
              allBranches: true,
            ),
          ))?.code,
          FailureCode.invalidEmail,
        );
        expect(
          await failureOf(
            const MemberDraft(
              displayName: 'Lucía Condori',
              email: 'lucia@illimani.bo',
              password: 'solamenteletras',
              roleId: 'r',
              allBranches: true,
            ),
          ),
          isNotNull,
        );
      },
    );

    test('needs a branch unless they work in all of them', () async {
      expect(
        (await failureOf(
          const MemberDraft(
            displayName: 'Lucía Condori',
            email: 'lucia@illimani.bo',
            password: 'caja2026x',
            roleId: 'r',
          ),
        ))?.code,
        FailureCode.branchRequired,
      );
    });

    test('tidies the name, the email and the phone', () async {
      final _Recorder repository = _Recorder();
      await AddMember(repository)(
        const MemberDraft(
          displayName: '  Lucía   Condori ',
          email: ' Lucia@Illimani.BO ',
          password: 'caja2026x',
          phone: '+591 7123 4567',
          roleId: 'r',
          allBranches: true,
          branchIds: <String>['c1'],
        ),
      );

      expect(repository.draft!.displayName, 'Lucía Condori');
      expect(repository.draft!.email, 'lucia@illimani.bo');
      expect(repository.draft!.phone, '71234567');
      expect(repository.draft!.branchIds, isEmpty);
    });
  });

  group('saving a role', () {
    test('needs a name and at least one permission', () async {
      final SaveRole save = SaveRole(_Recorder());

      expect(
        (await save((
          id: null,
          draft: const RoleDraft(name: ' x ', permissions: <String>{'a'}),
        ))).failureOrNull?.code,
        FailureCode.roleNameTooShort,
      );
      expect(
        (await save((
          id: null,
          draft: const RoleDraft(name: 'Noche', permissions: <String>{}),
        ))).failureOrNull?.code,
        FailureCode.roleNeedsPermission,
      );
    });

    test('tidies the name and creates or replaces', () async {
      final _Recorder recorder = _Recorder();
      final SaveRole save = SaveRole(recorder);

      await save((
        id: null,
        draft: const RoleDraft(
          name: '  Turno   noche ',
          description: ' Cierra ',
          permissions: <String>{'sale.create'},
        ),
      ));
      await save((
        id: 'r1',
        draft: const RoleDraft(name: 'Noche', permissions: <String>{'a'}),
      ));

      expect(recorder.roleCalls, <String>[
        'create Turno noche|Cierra',
        'update r1 Noche|',
      ]);
    });
  });

  group('the demo team', () {
    InMemoryTeamRepository demo() => InMemoryTeamRepository(
      session: InMemorySessionStore(),
      latency: Duration.zero,
    );

    test('the owner comes first and is never changed', () async {
      final InMemoryTeamRepository repository = demo();
      final List<TeamMember> members =
          (await repository.getMembers()).valueOrNull!;

      expect(members.first.isOwner, isTrue);
      final Result<TeamMember> update = await repository.updateMember(
        members.first.id,
        const MemberChanges(status: MemberStatus.suspended),
      );
      expect(update.failureOrNull?.code, FailureCode.lastOwnerCannotLeave);
      expect(
        (await repository.removeMember(members.first.id)).failureOrNull?.code,
        FailureCode.lastOwnerCannotLeave,
      );
    });

    test('an email is in the team only once', () async {
      final InMemoryTeamRepository repository = demo();
      final Result<MemberAdded> first = await repository.addMember(
        lucia.copyWithEmail('ana@illimani.bo'),
      );
      final Result<MemberAdded> again = await repository.addMember(
        lucia.copyWithEmail('ana@illimani.bo'),
      );

      expect(first.valueOrNull!.member.branches, isEmpty);
      expect(again.failureOrNull?.code, FailureCode.businessAlreadyRegistered);
    });

    test('roles count their members and reset gives a new password', () async {
      final InMemoryTeamRepository repository = demo();
      final Team team = (await GetTeam(repository)(const NoParams()))
          .valueOrNull!;

      expect(
        team.roles
            .firstWhere((TeamRole r) => r.id == 'role-cashier')
            .memberCount,
        1,
      );
      final String password = (await repository.resetPassword('member-cashier'))
          .valueOrNull!;
      expect(password, hasLength(10));
      expect(password, matches(RegExp(r'^(?=.*[a-zA-Z])(?=.*\d)')));
    });

    test('roles: unique names, templates and roles in use stay', () async {
      final InMemoryTeamRepository repository = demo();
      final TeamRole created = (await repository.createRole(
        const RoleDraft(
          name: 'Turno noche',
          permissions: <String>{'sale.create'},
        ),
      )).valueOrNull!;
      final Result<TeamRole> taken = await repository.createRole(
        const RoleDraft(
          name: 'turno NOCHE',
          permissions: <String>{'sale.create'},
        ),
      );
      expect(taken.failureOrNull?.code, FailureCode.roleNameTaken);

      expect(
        (await repository.deleteRole('role-stock')).failureOrNull?.code,
        FailureCode.systemRoleCannotBeDeleted,
      );
      await repository.updateMember(
        'member-cashier',
        MemberChanges(roleId: created.id),
      );
      expect(
        (await repository.deleteRole(created.id)).failureOrNull?.code,
        FailureCode.roleInUse,
      );

      await repository.updateRole(
        created.id,
        const RoleDraft(name: 'Noche', permissions: <String>{'sale.create'}),
      );
      final TeamMember lucia = (await repository.getMembers()).valueOrNull!
          .firstWhere((TeamMember m) => m.id == 'member-cashier');
      expect(lucia.roleName, 'Noche');

      await repository.updateMember(
        'member-cashier',
        const MemberChanges(roleId: 'role-cashier'),
      );
      expect(await repository.deleteRole(created.id), isA<Success<void>>());
      expect((await repository.getRoles()).valueOrNull, hasLength(4));
    });
  });
}

extension on MemberDraft {
  MemberDraft copyWithEmail(String email) => MemberDraft(
    displayName: displayName,
    email: email,
    password: password,
    roleId: 'role-cashier',
    branchIds: branchIds,
  );
}
