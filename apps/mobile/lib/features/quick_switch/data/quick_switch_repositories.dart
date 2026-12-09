import '../../../core/error/exceptions.dart';
import '../../../core/network/api_client.dart';
import '../../../core/network/api_guard.dart';
import '../../../core/network/api_session.dart';
import '../../../core/network/json.dart';
import '../../../core/services/device_info.dart';
import '../../../core/services/push_service.dart';
import '../../../core/utils/result.dart';
import '../../auth/data/datasources/in_memory_session_store.dart';
import '../../auth/domain/entities/membership.dart';
import '../../auth/domain/entities/user_account.dart';
import '../../auth/domain/repositories/session_repository.dart';
import '../../team/domain/team.dart';
import '../domain/quick_switch.dart';

/// [QuickSwitchRepository] against `/v1/auth/pin-switch` and
/// `/v1/me/memberships/{id}/pin`.
final class RemoteQuickSwitchRepository implements QuickSwitchRepository {
  RemoteQuickSwitchRepository({
    required ApiClient client,
    required ApiSession session,
    required SessionRepository store,
    DeviceInfoProvider? deviceInfo,
    PushService? push,
  }) : _client = client,
       _session = session,
       _store = store,
       _deviceInfo = deviceInfo,
       _push = push;

  final ApiClient _client;
  final ApiSession _session;
  final SessionRepository _store;
  final DeviceInfoProvider? _deviceInfo;
  final PushService? _push;

  @override
  Future<Result<List<PinUser>>> users() => guardApi(() async {
    final Object? data = await _client.get('/auth/pin-switch/users');
    return <PinUser>[
      for (final Json item in jsonList(data))
        PinUser(
          membershipId: item.str('membershipId'),
          name: item.str('name'),
          roleName: item.strOrNull('roleName') ?? '',
          isCurrent: item.flag('isCurrent'),
        ),
    ];
  });

  @override
  Future<Result<void>> switchTo(String membershipId, String pin) =>
      guardApi(() async {
        final Json dto = await _client.post(
          '/auth/pin-switch',
          body: <String, Object?>{
            'membershipId': membershipId,
            'pin': pin,
            'device': ?await _device(),
          },
        ) as Json;
        // Same business: its profile stays; branch and register too.
        final Object? business = _session.current?.payload['business'];
        await _session.start(dto);
        if (business != null) {
          await _session.updatePayload(<String, Object?>{'business': business});
        }
      });

  @override
  Future<Result<void>> setPin({
    required String pin,
    required String currentPassword,
  }) => guardApi(() async {
    final String? membershipId = _store.activeMembership?.id;
    if (membershipId == null) {
      throw const DataSourceException(FailureCode.memberNotFound);
    }
    await _client.put(
      '/me/memberships/$membershipId/pin',
      body: <String, Object?>{'pin': pin, 'currentPassword': currentPassword},
    );
    // `hasPin` comes with the memberships.
    final Object? memberships = await _client.get('/me/memberships');
    await _session.updatePayload(<String, Object?>{'memberships': memberships});
  });

  /// This installation, so the new session gets the push of this phone.
  Future<Json?> _device() async {
    final DeviceInfoProvider? info = _deviceInfo;
    if (info == null) return null;
    return (await info.current()).toJson(fcmToken: await _push?.token());
  }
}

/// The demo's PIN switch over the demo team: everyone starts with the PIN
/// [demoPin]; 5 wrong tries lock it 15 minutes, as in the backend.
final class InMemoryQuickSwitchRepository implements QuickSwitchRepository {
  InMemoryQuickSwitchRepository({
    required InMemorySessionStore session,
    required TeamRepository team,
    Duration? latency,
    DateTime Function()? now,
  }) : _session = session,
       _team = team,
       _latency = latency ?? const Duration(milliseconds: 220),
       _now = now ?? DateTime.now;

  static const String demoPin = '2580';
  static const String _ownerId = 'member-owner';
  static const int _maxAttempts = 5;

  final InMemorySessionStore _session;
  final TeamRepository _team;
  final Duration _latency;
  final DateTime Function() _now;

  final Map<String, String> _pins = <String, String>{
    _ownerId: demoPin,
    'member-manager': demoPin,
    'member-cashier': demoPin,
  };
  final Map<String, int> _failures = <String, int>{};
  final Map<String, DateTime> _lockedUntil = <String, DateTime>{};
  String _currentId = _ownerId;

  @override
  Future<Result<List<PinUser>>> users() => guardApi(() async {
    await Future<void>.delayed(_latency);
    final String? branchId = _session.activeBranch?.id;
    return <PinUser>[
      for (final TeamMember member in await _members())
        if (!member.isSuspended &&
            _pins.containsKey(member.id) &&
            (member.isOwner ||
                member.allBranches ||
                member.branches.any((BranchRef b) => b.id == branchId)))
          PinUser(
            membershipId: member.id,
            name: member.displayName,
            roleName: member.roleName,
            isCurrent: member.id == _currentId,
          ),
    ]..sort((PinUser a, PinUser b) => a.name.compareTo(b.name));
  });

  @override
  Future<Result<void>> switchTo(
    String membershipId,
    String pin,
  ) => guardApi(() async {
    await Future<void>.delayed(_latency);
    final TeamMember? member = (await _members())
        .where((TeamMember m) => m.id == membershipId && !m.isSuspended)
        .firstOrNull;
    final String? expected = _pins[membershipId];
    if (member == null || expected == null) {
      throw const DataSourceException(FailureCode.pinUserNotFound);
    }
    final DateTime? until = _lockedUntil[membershipId];
    if (until != null && until.isAfter(_now())) throw _locked(until);
    if (pin != expected) {
      final int failures = (_failures[membershipId] ?? 0) + 1;
      if (failures >= _maxAttempts) {
        _failures.remove(membershipId);
        final DateTime lockedUntil = _now().add(const Duration(minutes: 15));
        _lockedUntil[membershipId] = lockedUntil;
        throw _locked(lockedUntil);
      }
      _failures[membershipId] = failures;
      throw DataSourceException(
        FailureCode.invalidPin,
        details: <String, Object?>{'attemptsLeft': _maxAttempts - failures},
      );
    }
    _failures.remove(membershipId);
    _currentId = member.id;
    final (UserAccount user, Membership membership) = await _sessionOf(member);
    _session.switchTo(user, membership);
  });

  @override
  Future<Result<void>> setPin({
    required String pin,
    required String currentPassword,
  }) => guardApi(() async {
    await Future<void>.delayed(_latency);
    _pins[_currentId] = pin;
    _session.saveMemberships(<Membership>[
      for (final Membership membership in _session.memberships)
        membership.copyWith(hasPin: true),
    ]);
  });

  Future<List<TeamMember>> _members() async =>
      (await _team.getMembers()).valueOrNull ?? const <TeamMember>[];

  /// The demo owner keeps the demo account; the rest get their role.
  Future<(UserAccount, Membership)> _sessionOf(TeamMember member) async {
    const Membership owner = InMemorySessionStore.demoMembership;
    if (member.isOwner) {
      return (
        InMemorySessionStore.demoUser,
        owner.copyWith(hasPin: _pins.containsKey(member.id)),
      );
    }
    final TeamRole? role =
        ((await _team.getRoles()).valueOrNull ?? const <TeamRole>[])
            .where((TeamRole r) => r.id == member.roleId)
            .firstOrNull;
    return (
      UserAccount(
        id: 'user-${member.id}',
        fullName: member.displayName,
        provider: AuthProvider.email,
        email: member.email,
      ),
      Membership(
        id: member.id,
        businessId: owner.businessId,
        businessName: owner.businessName,
        businessSlug: owner.businessSlug,
        roleName: member.roleName,
        roleTemplate: role?.templateKey,
        permissions: role?.permissions ?? const <String>{},
        branches: member.allBranches ? owner.branches : member.branches,
        hasPin: true,
      ),
    );
  }

  DataSourceException _locked(DateTime until) => DataSourceException(
    FailureCode.pinLocked,
    details: <String, Object?>{
      'retryAfterSeconds': until.difference(_now()).inSeconds.clamp(1, 900),
    },
  );
}
