import '../../../../core/network/api_session.dart';
import '../../domain/entities/business_profile.dart';
import '../../domain/entities/membership.dart';
import '../../domain/entities/user_account.dart';
import '../../domain/repositories/session_repository.dart';
import 'auth_mappers.dart';

/// [SessionRepository] backed by the API session (tokens in secure storage).
///
/// Reads are synchronous from the cached payload (`user`, `memberships`,
/// `business`) restored at startup; writes update the cache and persist it.
final class ApiSessionStore implements SessionRepository {
  ApiSessionStore(this._session);

  final ApiSession _session;

  Map<String, Object?> get _payload =>
      _session.current?.payload ?? const <String, Object?>{};

  @override
  UserAccount? get currentUser {
    final Object? user = _payload['user'];
    return user is Map<String, Object?> ? AuthMappers.user(user) : null;
  }

  @override
  BusinessProfile? get currentBusiness {
    final Object? business = _payload['business'];
    if (business is! Map<String, Object?>) return null;
    if (business['id'] != _session.businessId) return null;
    return AuthMappers.business(business);
  }

  @override
  String get currentCashierName => currentUser?.fullName ?? '';

  @override
  bool get isSignedIn => _session.isSignedIn;

  @override
  bool get mustChangePassword {
    final Object? user = _payload['user'];
    return user is Map<String, Object?> && user['mustChangePassword'] == true;
  }

  @override
  void saveUser(UserAccount user) {
    final Object? current = _payload['user'];
    _session.updatePayload(<String, Object?>{
      'user': <String, Object?>{
        if (current is Map<String, Object?>) ...current,
        'id': user.id,
        'displayName': user.fullName,
        'email': user.email,
      },
    });
  }

  @override
  void saveBusiness(BusinessProfile business) {
    _session.updatePayload(<String, Object?>{
      'business': <String, Object?>{
        'id': business.id,
        'name': business.name,
        'type': AuthMappers.businessTypeName(business.type),
        'department': AuthMappers.departmentName(business.department),
        'logoUrl': business.logoPath,
        'taxId': business.taxId,
      },
    });
  }

  /// Raw business JSON from `GET /business` (keeps every field).
  void saveBusinessJson(Map<String, Object?> json) =>
      _session.updatePayload(<String, Object?>{'business': json});

  @override
  void clearUser() => _session.end(notify: false);

  @override
  List<Membership> get memberships =>
      AuthMappers.memberships(_payload['memberships']);

  @override
  Membership? get activeMembership => memberships
      .where((Membership m) => m.businessId == _session.businessId)
      .firstOrNull;

  @override
  BranchRef? get activeBranch => activeMembership?.branches
      .where((BranchRef b) => b.id == _session.branchId)
      .firstOrNull;

  @override
  String? get activeCashRegisterId => _session.cashRegisterId;

  @override
  bool can(String permission) => activeMembership?.can(permission) ?? false;

  /// Memberships are stored as the API JSON (`GET /me/memberships`).
  @override
  void saveMemberships(List<Membership> memberships) {}

  void saveMembershipsJson(List<Object?> json) =>
      _session.updatePayload(<String, Object?>{'memberships': json});

  @override
  void selectBusiness(String businessId) =>
      _session.setContext(businessId: businessId, clearBranch: true);

  @override
  void selectBranch(String branchId) =>
      _session.setContext(branchId: branchId, clearCashRegister: true);

  @override
  void selectCashRegister(String? cashRegisterId) => cashRegisterId == null
      ? _session.setContext(clearCashRegister: true)
      : _session.setContext(cashRegisterId: cashRegisterId);
}
